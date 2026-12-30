# 海洋明星集章趣！

孩子在海生館找六張圖卡，掃描後用手指滑過或點按八隻小動物。收完才會蓋章，每一站都有一個動物小知識。六站可以自由安排順序。

## 快速試玩

開啟 [index.html](index.html)，點「試玩體驗」。每輪收齊後按「繼續試玩」，第六輪會出現慶祝動畫。選「模擬兌換」並確認，首頁就會出現標有「試玩」的票。按「結束試玩」回到原本的進度。試玩不會留下正式印章。

要測正式流程，可以用另一台裝置打開「查看圖卡」，或用「開始掃描 → 相簿選圖」選取一張 [PNG 站牌](print/cards/)。沒有相機權限時也能從相簿選圖。

[桌機首頁](docs/screenshots/desktop.jpg) · [手機首頁](docs/screenshots/mobile.jpg) · [收集畫面](docs/screenshots/collect.png) · [兌換完成](docs/screenshots/redeemed.png)

## 活動布置

1. 執行 `npm run build` 產生網站包 `dist/ocean-card-site.zip`，解壓縮後整包放在同一個 HTTPS 靜態網站目錄，保留相對路徑。開放給玩家前，請在預定網址完成實機測試。進度不會在不同網址來源、裝置或瀏覽器之間同步。
2. [A4 六頁站牌](print/ocean-cards.pdf) 一頁一站。建議用霧面紙直印，保留圖案四周的白底，避免玻璃反光。每個位置放一張圖卡，讓孩子可以正面拍到整隻動物。印好的站號方便布置，遊戲不限制收集順序。
3. 網頁只辨識這六款插畫。讓圖案佔畫面短邊約一半，放在框中間，拿穩手機。三次連續辨識相同圖案才開始本輪。相簿選圖辨識一次即可，照片與相機影像都在裝置內處理。
4. 集滿後請引導玩家到兌換處，讓工作人員看見「兌換獎勵」並確認。確認後首頁會出現「兌換完成」票，點開可看時間。在首頁仍可重播慶祝動畫。獎品名稱、庫存及實際櫃檯位置由活動方決定。

### 兌換限制

這是本機體驗票。正式進度與兌換時間存在瀏覽器的 localStorage，時間取自裝置。清除網站資料、在「玩法說明」中確認重置，或換瀏覽器都能重新開始。相簿選圖也能正式集章，無法證明到館。需要限制每人領取次數或管理有價獎品時，請另外串接身分驗證、後端一次性核銷及庫存紀錄。

## 站點與小知識

景點以屏東海生館為靈感，這些站牌是原創活動設計。展示內容和實際位置請以主辦方現場安排為準。

| 站別 | 觀察任務 | 教育資料 |
|---|---|---|
| 01 白鯨 | 聽聽牠會發出哪些聲音 | [國立海洋生物博物館](https://www.nmmba.gov.tw/cp.aspx?n=9E3D6DAB9708DB4C&s=8325FF04CC9D8BD5) |
| 02 企鵝 | 找找在水裡划動的短翅膀 | [英國南極調查局](https://legacy.bas.ac.uk/about_antarctica/wildlife/birds/penguins/index.php) |
| 03 綠蠵龜 | 猜猜牠喜歡吃什麼 | [NOAA Fisheries](https://www.fisheries.noaa.gov/species/green-turtle) |
| 04 小丑魚 | 觀察小丑魚躲在海葵的哪裡 | [國立海洋生物博物館](https://www.nmmba.gov.tw/News_Content.aspx?n=8588FEC0FA3DBDD1&s=96F2D7095535FCFE&sms=71BF036E2A0F6430) |
| 05 魟魚 | 看看身體兩旁的胸鰭怎麼動 | [蒙特雷灣水族館](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/bat-ray) |
| 06 水母 | 用手模仿水母一張一縮的動作 | [國立海洋生物博物館](https://www.nmmba.gov.tw/News_Cus2.aspx?CategorySN=101&n=99E24DAAC84279E4) |

## 資料夾結構

| 位置 | 內容 |
|---|---|
| index.html、css/、js/、assets/ | 網站本體，部署時只需要這些 |
| print/ | 列印用的站牌 PNG 與 A4 PDF |
| docs/ | 美術說明與畫面截圖 |
| scripts/ | 產生字型、內嵌圖片與站牌的工具 |
| tests/ | 辨識、相機與流程測試 |
| dist/ | 執行 `npm run build` 後產生的網站壓縮包 |

## 開發與驗證

網站可直接使用，不需安裝套件。重新製作素材及執行測試時，準備 Node.js、Google Chrome 並執行下列命令。

```sh
npm install
npm run assets
npm run cards
npm test
```

修改文案或插畫後執行 assets，會重新產生 LINE Seed TW 字型子集及 file:// 辨識用的內嵌圖片。字型授權見 [OFL](assets/fonts/LICENSE)。主視覺與六款貼紙的製作紀錄見 [美術說明](docs/art-direction.md)。修改站名及順序時，也要更新 js/app.js 與 scripts/print-cards.cjs 的對照表。

| 檢查 | 本次結果 |
|---|---|
| 辨識 | Chrome 109 個案例通過，包含原圖、印刷版、旋轉、縮小、昏暗、失焦、偏心、重複及不同多張、非目標影像 |
| 相機 | 用 canvas 串流模擬取景，測過連續三次判定、鎖定後換圖、關閉或完成後釋放、重掃與延遲授權 |
| 收集 | 觸控模擬、滑鼠滑動、鍵盤、最後一隻消失前退出、對位落章、減少動態模式 |
| 兌換 | 本機檔案與解壓後的 HTTP 網站均通過六站亂序集章、慶祝重播、取消及確認兌換、重載票卡、重置、試玩隔離及儲存失敗 |
| 版面與印刷 | Chrome 以 25 種視窗尺寸檢查，含 320 × 568 與橫向手機。六頁 A4 逐頁轉圖檢查 |
| 仍待現場驗證 | iPhone Safari、Android Chrome 的實體鏡頭與相簿、印刷色差、場館低光及反光、兒童單手操作與兌換動線 |

如要重建網站壓縮包，請在專案根目錄執行下列命令。主辦方的站牌和測試檔不會打包進玩家頁面。

```sh
npm run build
```
