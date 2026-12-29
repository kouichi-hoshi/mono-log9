import type { InfiniteData } from "@tanstack/react-query";
import type { ListPostsResult, PostRecord } from "@/lib/posts/types";

export type PostsPage = ListPostsResult & {
  // 次ページがある一覧の取得時に記録する。キャッシュ更新後の表示順からは推測しない。
  cursorAnchorId?: string;
  needsCursorRefresh?: boolean;
};

export type PostsInfiniteData = InfiniteData<PostsPage, string | undefined>;

export function flattenInfiniteItems(data: PostsInfiniteData | undefined): PostRecord[] {
  if (!data) {
    return [];
  }

  return data.pages.flatMap((page) => page.items);
}

export function rebuildInfiniteData(current: PostsInfiniteData, nextItems: PostRecord[]): PostsInfiniteData {
  if (current.pages.length === 0) {
    return {
      pageParams: [undefined],
      pages: [{ items: nextItems, hasNext: false, nextCursor: null }],
    };
  }

  const pageSizes = current.pages.map((page) => page.items.length);
  const lastPage = current.pages[current.pages.length - 1];
  const capacity = pageSizes.reduce((sum, size) => sum + size, 0);
  let fittedItems = nextItems;
  if (lastPage.cursorAnchorId) {
    // 先頭に追加しても境界の投稿まで残す。境界より後は次ページで取得する。
    const boundary = nextItems.findIndex((item) => item.id === lastPage.cursorAnchorId);
    if (boundary >= 0) fittedItems = nextItems.slice(0, boundary + 1);
  } else if (lastPage.hasNext && capacity > 0) {
    fittedItems = nextItems.slice(0, capacity);
  }

  let offset = 0;
  const pages = current.pages.map((page, index) => {
    const isLast = index === current.pages.length - 1;
    const remaining = Math.max(fittedItems.length - offset, 0);
    const size = isLast ? remaining : Math.min(pageSizes[index], remaining);
    const items = fittedItems.slice(offset, offset + size);
    offset += size;

    return {
      ...page,
      items,
    };
  });

  return {
    ...current,
    pages,
  };
}
