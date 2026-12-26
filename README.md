# PokeCatch 小参谋

给网页游戏 [Poke'Catch](https://pokecatch-online.app/) 用的 Edge / Chrome 侧边栏扩展，帮不熟悉宝可梦的玩家配队和挑交易。只看不点，不替你操作游戏。

## 功能

- **配队**：读取自己的宝可梦（跳过被地区锁定的）和正在打的章节，推荐阵容与出场顺序
- **交易**：按潜力、难抓程度和你缺什么，给页面上的挂单排序；图鉴没登记的剪影也能认出
- **速查**：属性克制、进化家族、种族值，附神奇宝贝百科链接
- **果子提醒**：到期前弹通知，不会自动吃

## 安装

1. 下载本仓库并解压到一个不会删的文件夹
2. 打开 `edge://extensions`（Chrome 为 `chrome://extensions`），开启“开发人员模式”
3. 点“加载解压缩的扩展”，选择有 `manifest.json` 的文件夹

更新代码后，在扩展页点“重新加载”。

## 它怎么读取游戏

只在你点“读取”按钮时运行一次，读取页面上的文字和宝可梦图片编号。不点击、不修改页面，不读写存档，不预测抽取结果，不上传数据。

剪影是靠图片编号认出来的，这是游戏没有直接显示的信息。

## 注意

- 游戏规则把“代替你玩”和“提前读取抽取结果”的工具算作弊，本扩展不做这两件事，但也没有得到官方批准，使用风险自负。
- 胜负和交易价值都是估算，没有计入具体招式、异色加成和 Mega。
- 非官方项目，与 Poke'Catch、任天堂、Game Freak、Creatures 及宝可梦公司无关。

## 数据来源

- 图鉴：[PokeAPI](https://github.com/PokeAPI/pokeapi)
- 道馆阵容：[pokecatchonline.com](https://pokecatchonline.com/gym-leaders/)，卡洛斯地区整理自游戏前端
- 交易费用：[pokecatch-online-guide](https://eeeeeeeedison.github.io/pokecatch-online-guide/)
