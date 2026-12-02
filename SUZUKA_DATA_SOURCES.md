# 鈴鹿サーキット地理データの出典

鈴鹿サーキット4輪フルコースの中心線・標高を再構築するため、公開地理データを利用しています。

- コース中心線：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)、[鈴鹿サーキット relation 284570](https://www.openstreetmap.org/relation/284570)。OpenStreetMapのデータベースライセンスは [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) です。
- 標高・横断勾配の参照：[国土地理院](https://www.gsi.go.jp/)の標高タイル。
- 変換用に参照した公開サンプルデータ：[akitakann/drift-shift の Suzuka track data](https://github.com/akitakann/drift-shift/tree/f8ae1f6b5ea34c65f307d358c923b4ee76ee16bb/assets/track/suzuka.txt)。同ファイルに記載されたOSM relation 284570と国土地理院の出典表記を引き継いでいます。

本ゲームでは中心線を約5.807kmに合わせて水平スケーリングし、走行ラインの標高・横断勾配・立体交差区間を保持しています。路面幅、縁石、ランオフ、コース外地形、建築物や観客席はゲーム用の追加表現です。公式測量図面や公式3Dデータそのものではありません。
