---
title: 仕様書 UI
source:
author:
published:
created: 2026-02-07
description:
tags:
---

# html構造

以下の階層構造を持つ

- 未ログイン
	- header
		- サービスロゴを表示
	- main
		- article（ウェルカムメッセージ）
	- footer

- ログイン済み
	- header
		- サービスロゴを非表示
		- モード切り替えとユーザーロゴを表示
	- main
	- footer（display:none;）

# レイアウト

- 本仕様書と既存の実装を基準とする。判断できない場合はユーザーに確認する
- レスポンシブデザインを採用する。

# ボタン

ボタンの配色、配置、間隔、確認ダイアログでの使い分けは[仕様書 ボタン](./仕様書%20ボタン.md)を参照する。
