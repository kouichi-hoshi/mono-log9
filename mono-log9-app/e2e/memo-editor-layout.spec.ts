import { expect, test, type Locator, type Page } from "@playwright/test";

const TOLERANCE = 1;
const GAP = 8;
const INPUT_HEIGHT = 44;
const BUTTON_MIN_WIDTH = 96;
const WIDE_LAYOUT_WIDTH = 768;

type MemoEditorParts = {
  container: Locator;
  input: Locator;
  buttons: Locator[];
};

async function openCreateEditor(page: Page): Promise<MemoEditorParts> {
  await page.goto("/?stubAuth=1&view=memo");
  const input = page.getByLabel("メモ本文");
  await expect(input).toBeVisible();

  return {
    container: page.locator("section").filter({ has: input }).last(),
    input,
    buttons: [page.getByRole("button", { name: "保存する" })],
  };
}

async function openEditEditor(page: Page): Promise<MemoEditorParts> {
  const content = `e2e-memo-layout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { input, buttons } = await openCreateEditor(page);
  await input.fill(content);
  await buttons[0].click();

  const card = page.locator('[data-testid^="post-card-"]').filter({ hasText: content });
  await card.getByRole("button", { name: "編集" }).click();

  const update = page.getByRole("button", { name: "更新する" });
  const container = page.locator("article").filter({ has: update }).last();
  await expect(container.getByLabel("メモ本文")).toHaveValue(content);

  return {
    container,
    input: container.getByLabel("メモ本文"),
    buttons: [container.getByRole("button", { name: "キャンセル" }), update],
  };
}

async function getBox(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("メモ入力欄の部品が見つかりません");
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

// 余白と枠線を除いた、親の内側の左右端
async function getContentEdges(container: Locator) {
  return container.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      left: rect.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
      right: rect.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight),
    };
  });
}

// 文言の行数と、文言に左右の余白・枠線を足した幅
async function measureLabel(button: Locator) {
  return button.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const style = getComputedStyle(element);
    const lineTops = new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top)));
    return {
      lines: lineTops.size,
      naturalWidth:
        range.getBoundingClientRect().width +
        parseFloat(style.paddingLeft) +
        parseFloat(style.paddingRight) +
        parseFloat(style.borderLeftWidth) +
        parseFloat(style.borderRightWidth),
    };
  });
}

function expectClose(actual: number, expected: number, message: string) {
  expect(Math.abs(actual - expected), `${message}: 実際 ${actual} / 期待 ${expected}`).toBeLessThanOrEqual(
    TOLERANCE
  );
}

const editors = [
  { name: "新規作成", open: openCreateEditor },
  { name: "編集", open: openEditEditor },
];

for (const { name, open } of editors) {
  for (const width of [320, 375, 767, 768, 1280]) {
    test(`memo editor layout: ${name}は幅${width}pxで入力欄の下にボタンを配置する`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const { container, input, buttons } = await open(page);

      const edges = await getContentEdges(container);
      const inputBox = await getBox(input);
      const buttonBoxes = await Promise.all(buttons.map(getBox));
      const firstButton = buttonBoxes[0];
      const lastButton = buttonBoxes[buttonBoxes.length - 1];

      expectClose(inputBox.x, edges.left, "入力欄の左端");
      expectClose(inputBox.right, edges.right, "入力欄の右端");
      expectClose(inputBox.height, INPUT_HEIGHT, "入力欄の高さ");

      for (const box of buttonBoxes) {
        expectClose(box.y - inputBox.bottom, GAP, "入力欄とボタンの間隔");
      }
      if (buttonBoxes.length === 2) {
        expectClose(lastButton.x - firstButton.right, GAP, "キャンセルと更新するの間隔");
      }
      expectClose(lastButton.right, edges.right, "右側のボタンの右端");

      if (width < WIDE_LAYOUT_WIDTH) {
        expectClose(firstButton.x, edges.left, "左側のボタンの左端");
        expectClose(firstButton.width, lastButton.width, "ボタンの等幅");
      } else {
        for (const [index, button] of buttons.entries()) {
          const { naturalWidth } = await measureLabel(button);
          expectClose(buttonBoxes[index].width, Math.max(BUTTON_MIN_WIDTH, naturalWidth), "ボタンの幅");
        }
      }
    });
  }

  test(`memo editor layout: ${name}は幅320pxで横スクロールせず文言が1行に収まる`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const { buttons } = await open(page);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);

    for (const button of buttons) {
      const { lines, naturalWidth } = await measureLabel(button);
      expect(lines).toBe(1);
      expect((await getBox(button)).width).toBeGreaterThanOrEqual(naturalWidth - TOLERANCE);
    }
  });
}
