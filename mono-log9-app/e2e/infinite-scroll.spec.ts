import { expect, test, type Page } from "@playwright/test";

// スタブ投稿は全テストで共有される。末尾の投稿を消すテストが、ほかの追加読み込みの
// カーソルを無効にしないよう、このファイル内は順番に実行する。
test.describe.configure({ mode: "default" });

test("メモ一覧で無限スクロールにより追加取得される", async ({ page }) => {
  await page.goto("/?stubAuth=1&view=memo");

  const cards = page.getByTestId("post-content");
  await expect(cards.first()).toBeVisible();
  const initialCount = await cards.count();

  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });

  await expect
    .poll(async () => cards.count(), {
      message: "追加取得後にカード数が増えること",
    })
    .toBeGreaterThan(initialCount);
});

test("終端到達後は追加取得sentinelが消える", async ({ page }) => {
  await page.goto("/?stubAuth=1&view=memo");

  for (let i = 0; i < 5; i += 1) {
    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
    });
    await page.waitForTimeout(300);
  }

  await expect(page.getByTestId("posts-load-more-sentinel")).toHaveCount(0);
});

test("メモからノートへ移動後に戻るとメモのスクロール位置を復元する", async ({ page }) => {
  await page.goto("/?stubAuth=1&view=memo");

  await expect(page.getByTestId("post-content").first()).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });

  const memoScrollY = await page.evaluate(() => window.scrollY);
  expect(memoScrollY).toBeGreaterThan(0);

  await page.getByRole("button", { name: "ノート" }).click();
  await expect(page).toHaveURL(/view=note/);

  await page.goBack();
  await expect(page).toHaveURL(/view=memo/);
  await expect
    .poll(async () => page.evaluate(() => window.scrollY), {
      message: "戻る操作後にメモ一覧のスクロールが最上部以外へ復元されること",
    })
    .toBeGreaterThan(0);
});

test("モード切替と戻るを繰り返してもメモのスクロール位置を復元する", async ({ page }) => {
  await page.goto("/?stubAuth=1&view=memo");

  await expect(page.getByTestId("post-content").first()).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  const memoScrollY = await page.evaluate(() => window.scrollY);
  expect(memoScrollY).toBeGreaterThan(0);

  await page.getByRole("button", { name: "ノート" }).click();
  await expect(page).toHaveURL(/view=note/);

  await page.getByRole("button", { name: "メモ" }).click();
  await expect(page).toHaveURL(/view=memo/);
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  const memoScrollY2 = await page.evaluate(() => window.scrollY);
  expect(memoScrollY2).toBeGreaterThan(0);

  await page.getByRole("button", { name: "ノート" }).click();
  await expect(page).toHaveURL(/view=note/);

  await page.goBack();
  await expect(page).toHaveURL(/view=memo/);
  await expect
    .poll(async () => page.evaluate(() => window.scrollY), {
      message: "1回目の戻る後にメモのスクロール位置が復元されること",
    })
    .toBeGreaterThan(0);

  await page.goBack();
  await expect(page).toHaveURL(/view=note/);

  await page.goBack();
  await expect(page).toHaveURL(/view=memo/);
  await expect
    .poll(async () => page.evaluate(() => window.scrollY), {
      message: "3回目の戻る後もメモのスクロール位置が最上部にならないこと",
    })
    .toBeGreaterThan(0);
});

const cards = (page: Page) => page.locator('[data-testid^="post-card-"]');

async function openMemoList(page: Page) {
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.goto("/?stubAuth=1&view=memo");
  await expect(cards(page)).toHaveCount(10);
  await expect(page.getByTestId("posts-load-more-sentinel")).toBeAttached();
}

async function saveMemo(page: Page, content: string) {
  await page.getByLabel("メモ本文").fill(content);
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(cards(page).filter({ hasText: content })).toBeVisible();
}

async function loadToEnd(page: Page) {
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.getByTestId("posts-load-more-sentinel")).toHaveCount(0, { timeout: 200 });
  }).toPass({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "追加取得を再試行" })).toHaveCount(0);
  await expect(page.getByText("cursor is invalid")).toHaveCount(0);
  return cards(page).evaluateAll((elements) => elements.map((element) => element.dataset.testid));
}

test("メモを追加した後に最後まで読み込んでも投稿が抜けない", async ({ page }) => {
  await openMemoList(page);
  const initialIds = await cards(page).evaluateAll((elements) => elements.map((element) => element.dataset.testid));

  await saveMemo(page, `e2e-pagination-add-${Date.now()}`);
  const ids = await loadToEnd(page);

  expect(ids).toEqual(expect.arrayContaining(initialIds));
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.length).toBeGreaterThan(11);
});

test("読み込み済みの末尾をごみ箱へ移しても続きを読み込める", async ({ page }) => {
  await openMemoList(page);

  const last = cards(page).last();
  const lastId = await last.getAttribute("data-testid");
  await last.getByRole("button", { name: "削除" }).click();
  await expect(page.getByTestId(lastId!)).toHaveCount(0);
  // 再取得中は sentinel が外れるため、1ページ目が揃うのを待ってから読み進める。
  await expect.poll(() => cards(page).count()).toBeGreaterThanOrEqual(10);
  const ids = await loadToEnd(page);

  expect(ids).not.toContain(lastId);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.length).toBeGreaterThan(10);
});

test("ごみ箱への移動が終わる前に続きを読み込んでも投稿が再表示されない", async ({ page }) => {
  await openMemoList(page);
  // 共有のスタブ投稿を減らさないよう、このテストで作ったメモを移動する。
  const content = `e2e-pagination-trash-${Date.now()}`;
  await saveMemo(page, content);
  const first = cards(page).filter({ hasText: content });
  const firstId = await first.getAttribute("data-testid");
  const postId = firstId!.replace("post-card-", "");

  // 応答を遅らせ、移動の完了より先に追加読み込みが始まる状態を作る。
  let releaseTrash = () => {};
  const trashHeld = new Promise<void>((resolve) => {
    releaseTrash = resolve;
  });
  let isTrashRequested = false;
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() === "POST" && request.postData()?.includes(`"postId":"${postId}"`)) {
      isTrashRequested = true;
      const response = await route.fetch();
      await trashHeld;
      await route.fulfill({ response });
      return;
    }
    await route.continue();
  });

  await first.getByRole("button", { name: "削除" }).click();
  await expect.poll(() => isTrashRequested).toBe(true);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByText("追加読み込み中")).toBeVisible();
  releaseTrash();
  await expect(page.getByTestId(firstId!)).toHaveCount(0);

  await expect.poll(() => cards(page).count()).toBeGreaterThan(9);
  const ids = await loadToEnd(page);
  expect(ids).not.toContain(firstId);
  expect(new Set(ids).size).toBe(ids.length);
});
