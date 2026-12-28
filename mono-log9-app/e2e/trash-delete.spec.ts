import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

async function saveAndTrashMemo(page: Page, content: string) {
  await page.getByLabel("メモ本文").fill(content);
  await page.getByRole("button", { name: "保存する" }).click();

  const memoCard = page.locator('[data-testid^="post-card-"]').filter({ hasText: content }).first();
  await expect(memoCard).toBeVisible();
  await memoCard.getByRole("button", { name: "削除" }).first().click();
  await expect(memoCard).toHaveCount(0);
}

async function createTrashedMemo(page: Page, content: string) {
  await page.goto("/?stubAuth=1&view=memo");
  await saveAndTrashMemo(page, content);
  await page.goto("/?stubAuth=1&view=trash");
  await expect(page.getByText(content)).toBeVisible();
}

test("trash delete: カードの完全に削除は確認なしで対象の1件だけ削除する", async ({ page }) => {
  const id = Date.now();
  const target = `e2e-trash-target-${id}`;
  const other = `e2e-trash-other-${id}`;
  await createTrashedMemo(page, other);
  await createTrashedMemo(page, target);

  const cards = page.locator('[data-testid^="trash-post-card-"]');
  const card = cards.filter({ hasText: target });
  const restore = card.getByRole("button", { name: "復元" });
  const remove = card.getByRole("button", { name: "完全に削除" });
  await expect(restore).toBeVisible();
  await expect(remove).toBeVisible();
  const restoreBox = await restore.boundingBox();
  const removeBox = await remove.boundingBox();
  if (!restoreBox || !removeBox) throw new Error("ごみ箱の操作ボタンが見つかりません");
  expect(removeBox.x - (restoreBox.x + restoreBox.width)).toBeCloseTo(16, 0);

  await remove.click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(cards.filter({ hasText: other })).toBeVisible();
});

test("trash delete: 右端の一括削除ボタンは選択時のみ有効になる", async ({ page }) => {
  const content = `e2e-trash-layout-${Date.now()}`;
  await createTrashedMemo(page, content);
  const card = page.locator('[data-testid^="trash-post-card-"]').filter({ hasText: content });
  const selected = page.getByRole("button", { name: "選択した投稿を完全に削除" });
  const empty = page.getByRole("button", { name: "ごみ箱を空にする" });
  const clear = page.getByRole("checkbox", { name: "選択を解除" });

  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(empty).toHaveCount(0);
    await expect(selected).toBeDisabled();
    const initial = await selected.boundingBox();

    await card.getByRole("checkbox").click();
    await expect(page.getByText("1件選択中")).toBeVisible();
    await expect(selected).toBeEnabled();
    await expect(empty).toHaveCount(0);
    const current = await selected.boundingBox();
    const row = await card.boundingBox();
    if (!initial || !current || !row) throw new Error("一括操作の位置を取得できません");
    expect(current.width).toBeCloseTo(initial.width, 0);
    expect(current.x).toBeCloseTo(initial.x, 0);
    const rightInset = row.x + row.width - (current.x + current.width);
    expect(rightInset).toBeGreaterThanOrEqual(0);
    expect(rightInset).toBeLessThanOrEqual(20);
    expect(current.x).toBeGreaterThanOrEqual(row.x);
    expect(current.x + current.width).toBeLessThanOrEqual(width);

    await clear.click();
    await expect(empty).toHaveCount(0);
    await expect(selected).toBeDisabled();
  }

  await page.getByRole("checkbox", { name: "表示中の投稿を選択" }).click();
  await expect(empty).toHaveCount(0);
  await selected.click();
  await expect(page.getByRole("alertdialog")).toHaveAccessibleName(/^\d+件の投稿を完全に削除しますか\?$/);
  await page.keyboard.press("Escape");
  await clear.click();
  await expect(empty).toHaveCount(0);
  await expect(selected).toBeDisabled();
});

test("trash delete: 履歴を戻ると確認を閉じ、進んだ後も投稿を未選択で保持する", async ({ page }) => {
  const content = `e2e-trash-history-${Date.now()}`;
  await createTrashedMemo(page, content);
  await page.getByRole("button", { name: "メモ", exact: true }).click();
  await expect(page).toHaveURL(/view=memo/);
  await page.getByRole("button", { name: "ごみ箱", exact: true }).click();
  await expect(page).toHaveURL(/view=trash/);

  const card = page.locator('[data-testid^="trash-post-card-"]').filter({ hasText: content });
  const checkbox = card.getByRole("checkbox");
  const bulk = page.getByRole("button", { name: "選択した投稿を完全に削除" });
  await checkbox.click();
  await bulk.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/view=memo/);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel("メモ本文")).toBeVisible();

  await page.goForward();
  await expect(page).toHaveURL(/view=trash/);
  await expect(card).toBeVisible();
  await expect(checkbox).not.toBeChecked();
  await expect(bulk).toBeDisabled();
  await expect(dialog).toHaveCount(0);
});

test("trash delete: 選択した投稿を完全に削除できる", async ({ page }) => {
  const content = `e2e-trash-bulk-${Date.now()}`;
  await createTrashedMemo(page, content);

  const targetTrashCard = page
    .locator('[data-testid^="trash-post-card-"]')
    .filter({ hasText: content })
    .first();
  await targetTrashCard.getByRole("checkbox").click();
  await page.getByRole("button", { name: "選択した投稿を完全に削除" }).click();

  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("button", { name: "キャンセル" })).toBeFocused();
  await expect(dialog.getByText("この操作は取り消せません。")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(targetTrashCard.getByRole("checkbox")).toBeChecked();

  await page.getByRole("button", { name: "選択した投稿を完全に削除" }).click();
  await expect(page.getByText("1件の投稿を完全に削除しますか?")).toBeVisible();
  await page.getByRole("button", { name: "完全に削除する" }).click();

  await expect(page.getByText(content)).toHaveCount(0);
});

test("trash delete: 表示中の10件を完全に削除すると未取得の投稿が表示される", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.goto("/?stubAuth=1&view=memo");
  const prefix = `e2e-trash-pagination-${Date.now()}-`;
  const contents = Array.from({ length: 11 }, (_, i) => prefix + String(i).padStart(2, "0"));
  for (const content of contents) {
    await saveAndTrashMemo(page, content);
  }

  await page.goto("/?stubAuth=1&view=trash");
  const cards = page.locator('[data-testid^="trash-post-card-"]');
  await expect(cards).toHaveCount(10);
  await expect(page.getByTestId("posts-load-more-sentinel")).toBeAttached();
  const loaded = await cards.allTextContents();
  const remaining = contents.filter((content) => !loaded.some((text) => text.includes(content)));
  expect(remaining.length).toBeGreaterThan(0);

  await page.getByRole("checkbox", { name: "表示中の投稿を選択" }).click();
  await expect(page.getByText("10件選択中")).toBeVisible();
  const bulk = page.getByRole("button", { name: "選択した投稿を完全に削除" });
  await bulk.click();
  await expect(page.getByRole("alertdialog")).toHaveAccessibleName("10件の投稿を完全に削除しますか?");
  await page.getByRole("button", { name: "完全に削除する" }).click();

  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  const previouslyUnloaded = cards.filter({ hasText: new RegExp(remaining.join("|")) });
  await expect(previouslyUnloaded.first()).toBeVisible();
  const refreshed = await cards.allTextContents();
  for (const text of loaded) expect(refreshed).not.toContain(text);
  await expect(bulk).toBeDisabled();
  await expect(page.getByRole("button", { name: "追加取得を再試行" })).toHaveCount(0);
  await expect(page.getByText("cursor is invalid")).toHaveCount(0);
});
