# スロ探究の配信

[スロ探究](https://nick-shu3.github.io/docs/slot-tankyu/)はこのポートフォリオリポジトリから配信します。編集・検証の正本は [nick-shu3/slot-tankyu](https://github.com/nick-shu3/slot-tankyu) です（閲覧には権限が必要です）。

1. 編集側でPRをレビューし、検査が通った版をマージします。
2. 編集側の最新mainから、公開側の最新mainを基にした配信ブランチへ、編集側の `scripts/sync-portfolio.sh` で同期します。
3. このリポジトリの既存の秘密情報検査・必須verifyを通し、配信PRをマージします。GitHub Pagesで公開内容を確認します。

このディレクトリの元データ・生成スクリプトは、配信内容の再生成とCIの照合に使用します。過去の編集記録・検査は移行前の資料として残しています。
