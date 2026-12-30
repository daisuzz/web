---
created: "2026-12-30T20:50:00+09:00"
---

# DPoP

Demonstrating Proof of Possession。OAuth 2.0のアクセストークンとリフレッシュトークンをクライアントの秘密鍵に紐付け、**盗んだトークンだけではAPIを呼べないようにする**仕組み。RFC 9449として2023年9月に発行された（Proposed Standard）。

通常のアクセストークンはbearerトークンで、持っている人なら誰でも使える。DPoPでは、クライアントがHTTPリクエストごとに短いJWT（DPoP proof）へ署名して添え、サーバーが「トークンに紐付いた鍵の持ち主か」を確かめる。

TLSではなくアプリケーション層で完結するので、クライアント証明書を配れないSPAやモバイルアプリでも使える。

## 登場するもの

- **鍵ペア**: クライアントが生成する非対称鍵。ブラウザならWebCryptoで取り出し不可の鍵を作れる
- **DPoP proof**: リクエストごとに新しく作る署名付きJWT。`DPoP` ヘッダーで送る
- **DPoP-boundアクセストークン**: 公開鍵のハッシュが紐付いたトークン。JWTなら `cnf.jkt` に入る
- **nonce**（任意）: サーバーが渡す値。proofに含めさせることで、作り置きを防ぐ

## 流れ

```mermaid
sequenceDiagram
    participant C as クライアント
    participant A as 認可サーバー
    participant R as リソースサーバー
    Note over C: 鍵ペアを生成
    Note over C,A: トークンの取得
    C->>A: トークンリクエスト<br/>DPoP: proof（公開鍵入り）
    Note over A: proofを検証し<br/>公開鍵のハッシュをトークンに紐付ける
    A-->>C: アクセストークン（token_type: DPoP）
    Note over C,R: APIの呼び出し
    Note over C: リクエスト用のproofを作って署名
    C->>R: Authorization: DPoP トークン<br/>DPoP: proof（ath入り）
    Note over R: proofの署名と内容<br/>トークンに紐付いた鍵との一致を検証
    R-->>C: レスポンス
    Note over C,R: サーバーがnonceを要求する場合
    C->>R: nonceなしのリクエスト
    R-->>C: 401 use_dpop_nonce<br/>DPoP-Nonce: 値
    Note over C: nonceを入れてproofを作り直す
    C->>R: 再リクエスト
    R-->>C: レスポンス
```

- `Authorization` のスキームは `Bearer` ではなく `DPoP`。DPoPに紐付いたトークンが `Bearer` で送られてきたら、リソースサーバーは拒否しなければならない
- レスポンスの `token_type` が `Bearer` なら紐付いていない。DPoPの保護が必要なクライアントは、そのレスポンスを破棄する
- 認可サーバーがnonceを要求するときは、401ではなく400と `use_dpop_nonce` を返す

## DPoP proofの中身

ヘッダー:

| 項目 | 内容 |
| --- | --- |
| `typ` | `dpop+jwt` 固定 |
| `alg` | 非対称鍵の署名アルゴリズム。`none` やMACは不可 |
| `jwk` | 公開鍵。秘密鍵を含めてはいけない |

ペイロード:

| クレーム | 必須 | 内容 |
| --- | --- | --- |
| `jti` | ○ | 一意なID |
| `htm` | ○ | HTTPメソッド |
| `htu` | ○ | リクエスト先のURI（クエリとフラグメントは除く） |
| `iat` | ○ | 作成時刻 |
| `ath` | アクセストークンを送るとき | アクセストークンのSHA-256ハッシュ |
| `nonce` | サーバーから渡されたとき | サーバーが指定した値 |

例:

```json
{
  "jti": "3c2ee9bb-03ac-40cf-b812-00bfba341cee",
  "htm": "GET",
  "htu": "https://resource.example.com/resource",
  "iat": 1746807138,
  "ath": "fUHyO2r2Z3DZ53EsNrWBb0xWXoaNy59IiKCAqksmQEo"
}
```

proofはメソッド・URI・トークンに縛られているので、あるAPI向けのproofを別のAPIには流用できない。

## リフレッシュトークンと認可コード

- **リフレッシュトークン**: パブリッククライアントに発行したものはDPoPの鍵に紐付き、更新時も同じ鍵が必要になる。コンフィデンシャルクライアントのものは、もともとクライアント認証で守られているので紐付けない
- **認可コード**: 認可リクエストに `dpop_jkt`（公開鍵のハッシュ）を付けると、認可コードも鍵に紐付けられる

## 防げるもの・防げないもの

| 攻撃 | 効果 | 理由 |
| --- | --- | --- |
| ログや通信経路から漏れたアクセストークンの悪用 | 防げる | 秘密鍵がないとproofを作れない |
| 悪意あるリソースサーバーが受け取ったトークンを別のAPIで使う | 防げる | proofの `htu` が合わない |
| 盗んだproofの再送 | 部分的 | 有効時間を短くし、`jti` の使用済みチェックやnonceで狭める |
| proofの作り置き | nonceが必要 | 未来の `iat` を持つproofを先に作って持ち出せる |
| XSS | 防げない | 鍵を取り出せなくても、その場で署名させられる |
| リクエストボディの改ざん | 対象外 | 署名はメソッドとURIだけ。完全性はTLSに任せる |

クライアント認証の代わりにはならず、HTTPSも必須。

ブラウザで動くSPAでは、XSSで鍵を使われる問題が残る。鍵を取り出し不可にすることで防げるのは、鍵そのものを持ち出してオフラインで使い続けられること。

## DBSCとの違い

[[dbsc]] も「盗まれても鍵がなければ使えない」という考え方は同じ。守る対象と、証明するタイミングが違う。

| | DPoP | DBSC |
| --- | --- | --- |
| 守る対象 | OAuthのトークン | ログインセッションのCookie |
| 証明のタイミング | リクエストごと | 短命Cookieの更新時 |
| 鍵を扱う主体 | アプリケーションのコード | ブラウザ |
| クライアントの改修 | 必要（proofの生成とnonceの処理） | 基本的に不要 |
| 標準化 | RFC 9449 | W3Cの草案 |

DPoPは毎回証明するので、盗まれたトークンが素通りする期間がない。その代わり、クライアントもAPIもリクエストごとに署名・検証の処理が増える。

## 実装でつまずきやすい点

- **`jti` の使用済みチェックは複数台で共有が要る**: RFCでは任意。サーバーごとのメモリに持つと、別のサーバーへの再送を見逃す
- **`htu` はクライアントから見たURIと比べる**: リバースプロキシやTLS終端の後ろでは、アプリが認識するスキームやホスト名が変わりうる。比較の前に正規化もする
- **nonceの再試行を最初から組み込む**: 400や401の `use_dpop_nonce` は正常な流れ。nonceは認可サーバーとリソースサーバーで別々に管理する
- **CORSの設定**: ブラウザから使うなら、`DPoP-Nonce` と `WWW-Authenticate` を `Access-Control-Expose-Headers` に入れないと読めない
- **時刻のずれ**: `iat` を見るので、端末の時計がずれていると拒否される。nonceを使えばサーバー側の時刻を基準にできる

### Spring Security

6.5でリソースサーバーの対応が入った。InfoQの記事によると、次の点に注意が要る。

- 7.0ではDPoPのクラスがあれば自動で有効だったが、7.1では `oauth2ResourceServer` に `.dPoP(...)` を明示しないと有効にならない。上げただけで検証が止まる可能性がある
- `jti` の使用済みチェックは標準ではメモリ上のキャッシュ。6.5.12と7.1.1からは `DPoPProofReplayValidator` を差し替えられるので、複数台構成ならRedisなどの共有キャッシュにする
- 7.1.1の時点でnonceには対応していない

## 対応状況（2026年12月時点）

| サービス・製品 | 状況 |
| --- | --- |
| AT Protocol（Bluesky） | OAuthの全クライアントで必須。nonceも必須で、寿命は最長5分 |
| Google OAuth | リフレッシュトークンだけが対象。アクセストークンはBearerのまま |
| Keycloak | 23.0でプレビュー、26.4（2025年9月）で正式対応 |
| Spring Security | 6.5でリソースサーバーが対応 |

Keycloakも、パブリッククライアントのリフレッシュトークンだけを紐付ける設定ができる。長命なリフレッシュトークンだけを守り、短命なアクセストークンはBearerのままにすれば、API側を変えずに導入できる。

## バージョンについて

本ノートの内容はRFC 9449（2023年9月）と、Spring Security 6.5〜7.1.1、Keycloak 26.4を前提にしている。

## 出典

- [RFC 9449: OAuth 2.0 Demonstrating Proof of Possession (DPoP)](https://www.rfc-editor.org/rfc/rfc9449)
- [OAuth 2.0 DPoP-bound Access Tokens - Spring Security](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/dpop-tokens.html)
- [Spring Security 7のDPoPとToken Exchange - InfoQ](https://infoq.com/articles/spring-security-7-server-side-dpop-token-exchange)
- [The DPoP Storage Paradox - InfoQ](https://infoq.com/articles/dpop-key-storage-unsolved-problem)
- [OAuth - AT Protocol](https://atproto.com/specs/oauth)
- [DPoP Adoption Guide - Google for Developers](https://developers.google.com/identity/protocols/oauth2/resources/dpop-adoption)
- [Using OAuth 2.0 for Web Server Applications - Google for Developers](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Official Support for DPoP in Keycloak 26.4](https://www.keycloak.org/2025/10/dpop-support-26-4)
- [Keycloak 26.4.0 released](https://www.keycloak.org/2025/09/keycloak-2640-released)

#oauth #security #authentication #web #ietf #rfc
