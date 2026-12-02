---
created: 2026-12-02
---

# OIDCフェデレーション

外部のIdPが発行したOIDCのIDトークン（JWT）を、クラウド側が「信頼できる発行元のトークン」として受け入れ、それと引き換えに**短命な自前の認証情報**を発行する仕組み。CI/CDやほかのクラウドで動くワークロードなど、マシン同士の認証でよく使われる。「Workload Identity Federation」とも呼ばれる。

狙いは、アクセスキーやサービスアカウントキーなどの**長期シークレットを外部に置かない**こと。CIのシークレットにキーを保存する必要がなくなるので、漏洩やローテーションの問題がまるごと消える。

## 基本の流れ

```mermaid
sequenceDiagram
    participant W as ワークロード (例: GitHub Actionsのジョブ)
    participant I as IdP (例: token.actions.githubusercontent.com)
    participant S as クラウドのSTS
    W->>I: IDトークンを要求
    I-->>W: 署名付きJWT (iss / sub / aud …)
    W->>S: JWTを提示してトークン交換
    S->>I: 公開鍵 (JWKS) を取得し署名を検証
    S-->>W: 期限付きの一時認証情報
```

1. **事前に信頼関係を登録する**: クラウド側に「この発行元（`iss`）が出すトークンを信頼する」と登録する。秘密を共有するわけではなく、信頼するのは発行元の公開鍵だけ。
2. **IdPがトークンを発行する**: ワークロードの実行時に、IdPが「誰が・どこで動いているか」を表すクレーム（`sub`、`aud` など）を入れたJWTを発行する。
3. **トークンを交換する**: クラウドのSTSが署名とクレームを検証し、条件に合えば一時認証情報を返す。

## 各クラウドでの呼び名と実装

| クラウド | 名称 | 交換の仕組み | クレームの絞り込み |
| --- | --- | --- | --- |
| AWS | IAM OIDC identity provider | STS `AssumeRoleWithWebIdentity` でIAMロールを引き受ける | ロールの信頼ポリシーの `Condition`（例: `token.actions.githubusercontent.com:sub`） |
| Google Cloud | Workload Identity Federation | OAuth 2.0 Token Exchangeに沿って、Security Token Serviceがフェデレーテッドトークンを発行する。IAMロールを直接付与するか、サービスアカウントの権限借用（impersonate）に使う | workload identity poolのattribute mapping / attribute condition（CEL式） |
| Microsoft Entra ID | Workload identity federation（federated identity credential） | アプリ登録またはユーザー割り当てマネージドIDにfederated identity credentialを設定する | `issuer`/`subject`/`audience` の完全一致（大文字小文字を区別し、ワイルドカードは不可）。柔軟な条件を書けるflexible federated identity credentialはプレビュー |

## GitHub Actions → AWS の例

AWS側では、IAMにプロバイダURL `https://token.actions.githubusercontent.com`、audience `sts.amazonaws.com` のOIDCプロバイダを作る。続いてロールの信頼ポリシーで `sub` を絞り込む。

ワークフロー側:

```yaml
permissions:
  id-token: write   # これがないとOIDCトークンが発行されない
  contents: read
steps:
  - uses: aws-actions/configure-aws-credentials@v4
    with:
      role-to-assume: arn:aws:iam::123456789012:role/deploy
      aws-region: ap-northeast-1
```

GitHub-hosted runnerだけでなく、[[codebuild-hosted-github-actions-runner]] のようなself-hosted構成でも同じやり方が使える。

## 注意点

- **`sub` などの条件を必ず絞る**: 発行元だけを信頼して条件を付けないと、同じIdPを使う無関係なリポジトリやジョブからでもロールを引き受けられてしまう。AWSのドキュメントも、GitHubを信頼するロールでは `sub` 条件を評価するよう推奨している。
- **ワークロード側の安全性は別問題**: 信頼しているリポジトリ・ブランチのワークフロー自体が乗っ取られると、正規のトークンが発行されてしまう。OIDCが保証するのは「どこで動いているか」までで、そこで動くコードの安全性までは保証しない。
- Entraでは設定値のミスがあっても保存は成功してしまい、トークン交換を試すまで気付けない。設定の反映にも時間差がある。

## OpenID Federation 1.0 との違い

名前が似ているが、OpenID Foundationの「OpenID Federation 1.0」は別物。こちらはTrust Anchor → Intermediate → Leafという階層で、署名付きのEntity Statement（JWT）を連ねたTrust Chainを作り、多数の組織のOP/RPの間で信頼とメタデータを自動的に確立するための仕様。上で書いたクラウドのワークロード認証とは目的が違う。

## 出典

- [OIDC federation - AWS Identity and Access Management](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_oidc.html)
- [Configuring OpenID Connect in Amazon Web Services - GitHub Docs](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)
- [Secure AWS automation with GitHub Actions and OIDC - AWS Builder Center](https://builder.aws.com/content/3LSll2cHVL7QLqIdmDoudMOwczL/secure-aws-automation-with-github-actions-and-openid-connect-oidc)
- [Workload Identity Federation - Google Cloud](https://docs.cloud.google.com/iam/docs/workload-identity-federation)
- [Workload identity federation - Microsoft Entra](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation)
- [Configure an app to trust an external identity provider - Microsoft Entra](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-create-trust)
- [Flexible federated identity credentials - Microsoft Entra](https://learn.microsoft.com/en-us/entra/workload-id/workload-identities-flexible-federated-identity-credentials)
- [OpenID Federation 1.0](https://openid.net/specs/openid-federation-1_0.html)

#oidc #authentication #security #cloud #ci-cd #github-actions #aws
