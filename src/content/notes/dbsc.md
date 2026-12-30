---
created: "2026-12-30T20:40:00+09:00"
---

# DBSC

Device Bound Session Credentials。ログインセッションを端末内の秘密鍵に紐付け、**盗んだCookieを別の端末で使い続けられないようにする**仕組み。W3CのWeb Application Security WGで策定中で、Chromeが先行して出荷している。

Cookieはbearerトークンなので、持っている人なら誰でも使える。インフォスティーラー（情報窃取型マルウェア）にCookieを抜かれると、パスワードも多要素認証も通らずにセッションを乗っ取られる。DBSCはCookieを短命にし、更新のたびに秘密鍵の所持を証明させることで、盗まれたCookieの価値を下げる。

## 登場するもの

- **鍵ペア**: セッションごとにブラウザが生成する。秘密鍵はWindowsならTPM、macOSならSecure Enclaveに置かれ、取り出せない
- **短命Cookie**: 通常のリクエストに付く認証用Cookie。Chromeのドキュメントの例では有効期限10分
- **登録エンドポイント**: 公開鍵を受け取り、セッション設定のJSONを返す
- **更新エンドポイント**: 署名を検証し、新しい短命Cookieを発行する

## 流れ

```mermaid
sequenceDiagram
    participant B as ブラウザ
    participant S as サーバー
    Note over B,S: 登録（ログイン時）
    B->>S: ログイン
    S-->>B: 通常のCookie<br/>Secure-Session-Registration
    Note over B: 鍵ペアを生成
    B->>S: POST 登録エンドポイント<br/>Secure-Session-Response（公開鍵入りの署名付きJWT）
    Note over S: 公開鍵をセッションに紐付けて保存
    S-->>B: セッション設定のJSON + 短命Cookie
    Note over B,S: 通常アクセス
    B->>S: リクエスト + 短命Cookie
    S-->>B: レスポンス
    Note over B,S: 更新（短命Cookieの期限切れ後）
    Note over B: 元のリクエストを保留
    B->>S: POST 更新エンドポイント<br/>Sec-Secure-Session-Id
    S-->>B: 403 + Secure-Session-Challenge
    Note over B: 秘密鍵で署名
    B->>S: POST 更新エンドポイント<br/>Secure-Session-Response（署名付きJWT）
    Note over S: 保存済みの公開鍵で検証
    S-->>B: 新しい短命Cookie
    B->>S: 保留していたリクエストを再開
```

- 更新時の403は正常系。ブラウザがチャレンジを事前にキャッシュしていれば、最初のPOSTで署名を送れるので1往復で済む
- 保留と更新はブラウザが行うので、フロントエンドのJavaScriptは基本的に変えなくてよい
- 公開鍵（JWTヘッダーの `jwk`）を送るのは登録時だけ。更新時は含めてはいけない

## 使うヘッダー

| ヘッダー | 向き | 役割 |
| --- | --- | --- |
| `Secure-Session-Registration` | サーバー→ブラウザ | 登録の開始を指示する。署名アルゴリズム、登録先の `path`、`challenge` を渡す |
| `Secure-Session-Response` | ブラウザ→サーバー | 署名付きJWT（DBSC proof） |
| `Secure-Session-Challenge` | サーバー→ブラウザ | 次の署名に使うチャレンジ。`id` で対象セッションを示す |
| `Sec-Secure-Session-Id` | ブラウザ→サーバー | 更新対象のセッションID |
| `Secure-Session-Skipped` | ブラウザ→サーバー | 更新を省略した理由（`unreachable` / `server_error` / `quota_exceeded`） |

JWTは `typ` が `dbsc+jwt`、`jti` にチャレンジの値が入る。

登録エンドポイントが返すJSONの例:

```json
{
  "session_identifier": "9c2b7f3e1a",
  "refresh_url": "/dbsc/refresh",
  "scope": {
    "origin": "https://example.com",
    "include_site": false
  },
  "credentials": [
    {
      "type": "cookie",
      "name": "auth_cookie",
      "attributes": "Path=/; Secure; HttpOnly; SameSite=Lax"
    }
  ]
}
```

更新エンドポイントのステータスコードの扱い:

- `403`: チャレンジに署名して再試行する
- 403・407・429以外の `4xx`: DBSCセッションを終了する
- `407` / `429` / `5xx`: 終了せずに処理を抜ける

## 防げるもの・防げないもの

表の下3行（XSS・CSRF・AiTM）は仕様の記述ではなく、仕組みから考えた整理。

| 攻撃 | 効果 | 理由 |
| --- | --- | --- |
| 盗んだCookieを別端末で使い続ける | 防げる | 秘密鍵がないと更新できない |
| 盗んだCookieを期限内に使う | 防げない | 短命Cookie自体は普通のCookie |
| 端末に居座るマルウェア | 防げない | その端末上でセッションを使える |
| 登録時点で端末が侵害されている | 防げない | 攻撃者の鍵を登録されうる |
| XSSで被害者のブラウザから操作する | 防げない | 正規のブラウザが正規のCookieを送る |
| CSRF | 防げない | 同上 |
| ログインを中継するフィッシング（AiTM） | 防げない | 中継した攻撃者側の鍵で登録できる。パスキーなどログイン側の対策が要る |

短命Cookieの寿命が、そのまま盗まれたときに悪用できる時間の上限になる。

DBSCに紐付かない長命Cookieを予備として残す構成もとれるが、そのCookieだけでログイン状態を復元できると抜け道になる。

## 接続ではなく鍵に紐付ける

先行する仕様に[Token Binding](https://www.rfc-editor.org/rfc/rfc8471)（RFC 8471）がある。鍵の所持をTLS接続ごとに証明させる方式で、TLSを中継・検査するプロキシと両立しにくく、Chromeはバージョン70で対応をやめた。

DBSCは証明をTLSではなくHTTPのヘッダーとエンドポイントで行う。証明は更新時だけなので、通常のリクエストは今までどおりCookieを見るだけでよい。その代わり、更新から次の更新までの間は盗まれたCookieが通る。

OAuthのトークンを同じように鍵へ紐付ける仕組みが[[dpop]]で、こちらはリクエストごとに証明する。

## 実装でつまずきやすい点

Report URIが本番導入で得た知見。

- **状態を共有のセッションデータに入れない**: ログイン直後の画面遷移と登録のPOSTは並行して走る。セッション全体を後勝ちで上書きする保存方式だと、紐付けが消えて気付かないうちに普通のCookie認証へ戻る。専用のキーに分けて保存する
- **更新のたびにCookieの値とチャレンジを変える**: 同じ値のCookieを返すとChromeがセッションを終了する
- **1世代前のCookieも受け付ける**: 更新中に飛んでいたリクエストは古いCookieを持っている。元の有効期限までは認める
- **DBSCのエンドポイントでリダイレクトしない**: ログイン画面へ302を返すと、保留中の画面遷移が固まる。401ならDBSCセッションを破棄して先へ進める
- **SSO経由のログインに注意**: SAMLなどでは登録のPOSTがクロスサイト扱いになり、`SameSite=Lax` のCookieが送られず401になる。最初の同一サイトのリクエストまで登録を遅らせる
- **チャレンジの不一致は攻撃とは限らない**: 並行した更新や応答の欠落で普通に起きる。新しいチャレンジを付けて403を返す。署名の不正は拒否する
- **localhostでは競合が再現しにくい**: 往復の遅延が大きいほど起きやすい

制約:

- HTTPSのページだけが対象。Partitioned Cookieには対応しない
- TPMは端末内で共有されるため、更新が多すぎるとレート制限にかかることがある
- 更新エンドポイントに届かない場合などは、更新せずにリクエストが送られることがある

## 対応状況（2026年12月時点）

| ブラウザ | 状況 |
| --- | --- |
| Chrome（Windows） | 145から段階的に展開し、146で一般提供 |
| Chrome（macOS） | 147から段階的に展開 |
| Firefox | standards-positionsのIssueに `position: negative` のラベル。ステータスはproposedで、議論では評価中とされている |
| Safari | 実装の発表は見つからなかった |

安全な鍵の保管場所がない端末や非対応のブラウザでは、通常のCookieのまま動く。既存のセッション管理に重ねる追加の防御層という位置付けになる。

macOSのChromeで手元で試すときの起動方法。Chromeを完全に終了してから実行する。

```bash
open -a "Google Chrome" --args --enable-features=DeviceBoundSessions,UseUnexportableKeyServiceInBrowserProcess,PersistDeviceBoundSessions
```

## 導入事例と実装

- Google: 2026年5月にWorkspaceと個人のアカウントへ展開。セッション窃取が大きく減ったとしているが、数値は公開していない
- Report URI: 本番で運用し、PHPライブラリ [dbsc-php](https://github.com/report-uri/dbsc-php) を公開している
- Okta: ChromeのOrigin Trialに参加
- サーバー側ライブラリ（いずれも動作は未検証）: [spring-dbsc](https://github.com/yuukioosaka/spring-dbsc)（Spring Boot）、[dbsc-toolkit](https://sulimanabdulrazzaq.github.io/dbsc-toolkit/)（Node.js）、[dbsc-go](https://github.com/snowmerak/dbsc-go)（Go、実験的）、[tower-session-dbsc](https://github.com/bizkit-io/tower-session-dbsc)（Rust）

## バージョンについて

本ノートの内容はW3Cの編集者草案（2026年12月14日版）と、Chrome 145〜147での展開状況を前提にしている。草案なので、ヘッダー名やJSONの形は変わりうる。

## 出典

- [Device Bound Session Credentials（W3C編集者草案）](https://w3c.github.io/webappsec-dbsc/)
- [Device Bound Session Credentials（W3C公開草案）](https://www.w3.org/TR/dbsc/)
- [Device Bound Session Credentials (DBSC) - Chrome for Developers](https://developer.chrome.com/docs/web-platform/device-bound-session-credentials)
- [Protecting Cookies with Device Bound Session Credentials - Google](https://blog.google/security/protecting-cookies-with-device-bound-session-credentials/)
- [Prevent account takeovers with DBSC - Google Workspace Updates](https://workspaceupdates.googleblog.com/2026/05/prevent-account-takeovers-with-DBSC-now-generally-available-in-the-Chrome-browser-for-Windows.html)
- [The Chrome browser is getting a big safety upgrade - Android Authority](https://androidauthority.com/chrome-browser-dbsc-3672363/)（個人アカウントへの展開）
- [Everything I Learned Shipping Device Bound Session Credentials - Scott Helme](https://scotthelme.co.uk/everything-i-learned-shipping-device-bound-session-credentials/)
- [Device Bound Session Credentials lands in Chrome on macOS - Scott Helme](https://scotthelme.co.uk/device-bound-session-credentials-lands-in-chrome-on-macos/)
- [mozilla/standards-positions#912](https://github.com/mozilla/standards-positions/issues/912)
- [RFC 8471: The Token Binding Protocol Version 1.0](https://www.rfc-editor.org/rfc/rfc8471)
- [Token Binding - Wikipedia](https://en.wikipedia.org/wiki/Token_Binding)（Chromeの対応終了）
- [Protecting Auth Tokens - text/plain](https://textslashplain.com/2023/10/23/protecting-auth-tokens/)（TLS検査プロキシとの非互換）

#security #authentication #cookie #web #w3c #chrome
