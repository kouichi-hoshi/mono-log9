import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";

import AuthedScreen from "@/components/authed/AuthedScreen";
import { createDocFromPlainText, extractContentText } from "@/lib/posts/content";
import { comparePostsByCreatedAtDesc, comparePostsByTrashedAtDesc } from "@/lib/posts/sort";
import type { ListPostsInput, PostRecord } from "@/lib/posts/types";
import { toast } from "sonner";

jest.mock("sonner", () => {
  const toast = Object.assign(jest.fn(), { error: jest.fn() });
  return { toast };
});

jest.mock("@/components/ui/dialog", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const DialogContext = React.createContext<{
    open: boolean;
    setOpen: (nextOpen: boolean) => void;
  } | null>(null);

  const useDialogContext = () => {
    const context = React.useContext(DialogContext);
    if (!context) {
      return {
        open: true,
        setOpen: () => {},
      };
    }
    return context;
  };

  const Dialog = ({
    open,
    onOpenChange,
    children,
  }: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    children: React.ReactNode;
  }) => {
    const [internalOpen, setInternalOpen] = React.useState(false);
    const isControlled = typeof open === "boolean";
    const currentOpen = isControlled ? open : internalOpen;
    const setOpen = (nextOpen: boolean) => {
      if (!isControlled) {
        setInternalOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    };

    React.useEffect(() => {
      if (!currentOpen) {
        return;
      }

      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          if (!isControlled) {
            setInternalOpen(false);
          }
          onOpenChange?.(false);
        }
      };

      document.addEventListener("keydown", onKeyDown);
      return () => {
        document.removeEventListener("keydown", onKeyDown);
      };
    }, [currentOpen, isControlled, onOpenChange]);

    return <DialogContext.Provider value={{ open: currentOpen, setOpen }}>{children}</DialogContext.Provider>;
  };

  const DialogTrigger = ({
    asChild,
    children,
  }: {
    asChild?: boolean;
    children: React.ReactNode;
  }) => {
    const { setOpen } = useDialogContext();
    if (asChild && React.isValidElement<{ onClick?: () => void }>(children)) {
      return React.cloneElement(children, {
        onClick: () => {
          children.props.onClick?.();
          setOpen(true);
        },
      });
    }

    return (
      <button type="button" onClick={() => setOpen(true)}>
        {children}
      </button>
    );
  };

  const DialogContent = ({
    children,
    onKeyDown,
    onEscapeKeyDown,
    showCloseButton,
    ...restProps
  }: {
    children: React.ReactNode;
    onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
    onEscapeKeyDown?: (event: { preventDefault: () => void }) => void;
    showCloseButton?: boolean;
  } & React.HTMLAttributes<HTMLDivElement>) => {
    const { open, setOpen } = useDialogContext();
    if (!open) {
      return null;
    }
    void showCloseButton;
    return (
      <div
        role="dialog"
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.key !== "Escape") {
            return;
          }

          let prevented = false;
          onEscapeKeyDown?.({
            preventDefault: () => {
              prevented = true;
            },
          });
          if (!prevented) {
            setOpen(false);
          }
        }}
        {...restProps}
      >
        {children}
      </div>
    );
  };

  const DialogHeader = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  const DialogTitle = ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>;
  const DialogDescription = ({ children }: { children: React.ReactNode }) => <p>{children}</p>;
  const DialogFooter = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  const DialogPortal = ({ children }: { children: React.ReactNode }) => <>{children}</>;
  const DialogOverlay = () => null;
  const DialogClose = ({ children }: { children: React.ReactNode }) => <>{children}</>;

  return {
    Dialog,
    DialogTrigger,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
    DialogPortal,
    DialogOverlay,
    DialogClose,
  };
});

jest.mock("@/components/ui/alert-dialog", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const AlertDialogContext = React.createContext<{
    open: boolean;
    setOpen: (nextOpen: boolean) => void;
  } | null>(null);

  const useAlertDialogContext = () => {
    const context = React.useContext(AlertDialogContext);
    if (!context) {
      return {
        open: true,
        setOpen: () => {},
      };
    }
    return context;
  };

  const AlertDialog = ({
    open,
    onOpenChange,
    children,
  }: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    children: React.ReactNode;
  }) => {
    const [internalOpen, setInternalOpen] = React.useState(false);
    const isControlled = typeof open === "boolean";
    const currentOpen = isControlled ? open : internalOpen;
    const setOpen = (nextOpen: boolean) => {
      if (!isControlled) {
        setInternalOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    };
    return (
      <AlertDialogContext.Provider value={{ open: currentOpen, setOpen }}>
        {children}
      </AlertDialogContext.Provider>
    );
  };

  const AlertDialogContent = ({
    children,
    ...props
  }: {
    children: React.ReactNode;
  } & React.HTMLAttributes<HTMLDivElement>) => {
    const { open } = useAlertDialogContext();
    if (!open) {
      return null;
    }
    return (
      <div role="alertdialog" {...props}>
        {children}
      </div>
    );
  };

  const AlertDialogAction = ({
    children,
    onClick,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => {
    return (
      <button
        type="button"
        onClick={(event) => {
          onClick?.(event);
        }}
        {...props}
      >
        {children}
      </button>
    );
  };

  const AlertDialogCancel = ({
    children,
    onClick,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => {
    const { setOpen } = useAlertDialogContext();
    return (
      <button
        type="button"
        onClick={(event) => {
          onClick?.(event);
          setOpen(false);
        }}
        {...props}
      >
        {children}
      </button>
    );
  };

  const AlertDialogHeader = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  const AlertDialogFooter = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  const AlertDialogTitle = ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>;
  const AlertDialogDescription = ({ children }: { children: React.ReactNode }) => <p>{children}</p>;
  const AlertDialogPortal = ({ children }: { children: React.ReactNode }) => <>{children}</>;
  const AlertDialogOverlay = () => null;
  const AlertDialogTrigger = ({ children }: { children: React.ReactNode }) => <>{children}</>;

  return {
    AlertDialog,
    AlertDialogPortal,
    AlertDialogOverlay,
    AlertDialogTrigger,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogFooter,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogAction,
    AlertDialogCancel,
  };
});

jest.mock("@/components/ui/popover", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const PopoverContext = React.createContext<{
    open: boolean;
    setOpen: (nextOpen: boolean) => void;
  } | null>(null);

  const usePopoverContext = () => {
    const context = React.useContext(PopoverContext);
    if (!context) {
      return {
        open: false,
        setOpen: () => {},
      };
    }
    return context;
  };

  const Popover = ({ children }: { children: React.ReactNode }) => {
    const [open, setOpen] = React.useState(false);
    return <PopoverContext.Provider value={{ open, setOpen }}>{children}</PopoverContext.Provider>;
  };

  const PopoverTrigger = ({
    asChild,
    children,
  }: {
    asChild?: boolean;
    children: React.ReactNode;
  }) => {
    const { setOpen } = usePopoverContext();
    if (asChild && React.isValidElement<{ onClick?: () => void }>(children)) {
      return React.cloneElement(children, {
        onClick: () => {
          children.props.onClick?.();
          setOpen(true);
        },
      });
    }

    return (
      <button type="button" onClick={() => setOpen(true)}>
        {children}
      </button>
    );
  };

  const PopoverContent = ({
    children,
    ...props
  }: {
    children: React.ReactNode;
  } & React.HTMLAttributes<HTMLDivElement>) => {
    const { open } = usePopoverContext();
    if (!open) {
      return null;
    }
    return (
      <div {...props}>
        {children}
      </div>
    );
  };

  return {
    Popover,
    PopoverTrigger,
    PopoverContent,
  };
});

jest.mock("@/app/actions/postActions", () => ({
  createPostAction: jest.fn(),
  deleteTrashPostsAction: jest.fn(),
  listPostsAction: jest.fn(),
  moveToTrashAction: jest.fn(),
  restoreFromTrashAction: jest.fn(),
  setFavoriteAction: jest.fn(),
  updatePostAction: jest.fn(),
}));

jest.mock("@/lib/auth/client", () => ({
  signInGoogle: jest.fn(),
  signOutToRoot: jest.fn(async () => "/"),
}));

jest.mock("@/lib/auth/logoutCleanup", () => ({
  cleanupAfterLogout: jest.fn(),
}));

jest.mock("next/navigation", () => {
  const React = jest.requireActual<typeof import("react")>("react");

  const listeners = new Set<() => void>();
  let currentQuery = "";
  let shouldSyncPush = true;
  let pushDelayMs = 0;

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const toQueryString = (href: string) => {
    const url = new URL(href, "http://localhost");
    return url.search.startsWith("?") ? url.search.slice(1) : "";
  };

  const push = jest.fn((href: string) => {
    if (!shouldSyncPush) {
      return;
    }

    const nextQuery = toQueryString(href);
    if (pushDelayMs > 0) {
      window.setTimeout(() => {
        currentQuery = nextQuery;
        notify();
      }, pushDelayMs);
      return;
    }

    currentQuery = nextQuery;
    notify();
  });

  const replace = jest.fn((href: string) => {
    currentQuery = toQueryString(href);
    notify();
  });

  return {
    useRouter: () => ({
      push,
      replace,
    }),
    useSearchParams: () => {
      React.useSyncExternalStore(
        (listener: () => void) => {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        () => currentQuery
      );

      return new URLSearchParams(currentQuery);
    },
    __mockNavigation: {
      setQuery(query: string) {
        currentQuery = query;
        notify();
      },
      getPushMock() {
        return push;
      },
      getReplaceMock() {
        return replace;
      },
      reset() {
        currentQuery = "";
        shouldSyncPush = true;
        pushDelayMs = 0;
        listeners.clear();
        push.mockClear();
        replace.mockClear();
      },
      setPushSyncEnabled(enabled: boolean) {
        shouldSyncPush = enabled;
      },
      setPushDelayMs(ms: number) {
        pushDelayMs = ms;
      },
    },
  };
});

type NavigationMock = {
  __mockNavigation: {
    setQuery: (query: string) => void;
    getPushMock: () => jest.Mock;
    getReplaceMock: () => jest.Mock;
    reset: () => void;
    setPushSyncEnabled: (enabled: boolean) => void;
    setPushDelayMs: (ms: number) => void;
  };
};

function getNavigationMock() {
  return jest.requireMock("next/navigation") as NavigationMock;
}

type PostActionsModule = {
  createPostAction: jest.Mock;
  deleteTrashPostsAction: jest.Mock;
  listPostsAction: jest.Mock;
  moveToTrashAction: jest.Mock;
  restoreFromTrashAction: jest.Mock;
  setFavoriteAction: jest.Mock;
  updatePostAction: jest.Mock;
};

function getPostActionsMock() {
  return jest.requireMock("@/app/actions/postActions") as PostActionsModule;
}

type AuthClientModule = {
  signInGoogle: jest.Mock;
  signOutToRoot: jest.Mock;
};

function getAuthClientMock() {
  return jest.requireMock("@/lib/auth/client") as AuthClientModule;
}

type LogoutCleanupModule = {
  cleanupAfterLogout: jest.Mock;
};

function getLogoutCleanupMock() {
  return jest.requireMock("@/lib/auth/logoutCleanup") as LogoutCleanupModule;
}

function renderAuthedScreen(props?: Partial<ComponentProps<typeof AuthedScreen>>) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  const rendered = render(
    <QueryClientProvider client={queryClient}>
      <AuthedScreen authMode="stub" {...props} />
    </QueryClientProvider>
  );

  return { ...rendered, queryClient };
}

async function findTodayLearningNoteCard() {
  const noteContent = (await screen.findAllByTestId("post-content")).find((element) =>
    element.textContent?.includes("今日の学び")
  );
  return noteContent?.closest("article") ?? null;
}

const basePosts: PostRecord[] = [
  {
    id: "post-001",
    mode: "memo",
    content: createDocFromPlainText("買い物メモ: 牛乳、パン、トマト"),
    contentText: "買い物メモ: 牛乳、パン、トマト",
    createdAt: "2026-02-08 09:12",
    favorite: false,
  },
  {
    id: "post-002",
    mode: "note",
    content: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "今日の学び" }],
        },
        {
          type: "paragraph",
          content: [{ type: "text", text: "内容" }],
        },
      ],
    },
    contentText: "今日の学び\n\n内容",
    createdAt: "2026-02-07 21:05",
    favorite: true,
  },
  {
    id: "post-003",
    mode: "memo",
    content: createDocFromPlainText("打ち合わせは金曜 14:00 から"),
    contentText: "打ち合わせは金曜 14:00 から",
    createdAt: "2026-02-07 10:45",
    favorite: false,
  },
  {
    id: "trash-001",
    mode: "memo",
    content: createDocFromPlainText("破棄候補メモ: 先週の打ち合わせメモ"),
    contentText: "破棄候補メモ: 先週の打ち合わせメモ",
    createdAt: "2026-01-30 16:20",
    trashedAt: "2026-02-08 12:41",
    favorite: false,
  },
  {
    id: "trash-002",
    mode: "note",
    title: "古い設計メモ",
    content: createDocFromPlainText("旧バージョンの設計メモ"),
    contentText: "旧バージョンの設計メモ",
    createdAt: "2026-01-28 09:10",
    trashedAt: "2026-02-08 10:05",
    favorite: false,
  },
  {
    id: "trash-003",
    mode: "memo",
    content: createDocFromPlainText("削除予定: 一時メモ"),
    contentText: "削除予定: 一時メモ",
    createdAt: "2026-01-25 20:02",
    trashedAt: "2026-02-07 19:55",
    favorite: false,
  },
];

function clonePosts(posts: PostRecord[]): PostRecord[] {
  return posts.map((post) => ({
    ...post,
    content: JSON.parse(JSON.stringify(post.content)),
  }));
}

function getScopedPosts(input: ListPostsInput, source: PostRecord[]): PostRecord[] {
  return input.view === "trash"
    ? source
        .filter((post) => typeof post.trashedAt !== "undefined")
        .sort(comparePostsByTrashedAtDesc)
    : source
        .filter((post) => {
          if (typeof post.trashedAt !== "undefined") {
            return false;
          }

          if (post.mode !== input.view) {
            return false;
          }

          if (input.favoriteOnly && !post.favorite) {
            return false;
          }

          return true;
        })
        .sort(comparePostsByCreatedAtDesc);
}

function resolveCursorStartIndex(items: PostRecord[], cursor: string | undefined): number {
  if (typeof cursor === "undefined") {
    return 0;
  }

  const index = items.findIndex((post) => post.id === cursor);
  if (index === -1) {
    return items.length;
  }

  return index + 1;
}

function getRenderedPostIds(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll<HTMLElement>('article[data-testid^="post-card-"]'))
    .map((node) => node.dataset.testid?.replace(/^post-card-/, ""))
    .filter((value): value is string => typeof value === "string" && value.length > 0);
}

describe("AuthedScreen", () => {
  let mutablePosts: PostRecord[];

  beforeEach(() => {
    jest.clearAllMocks();
    getNavigationMock().__mockNavigation.reset();
    mutablePosts = clonePosts(basePosts);

    getPostActionsMock().listPostsAction.mockImplementation(async (input: ListPostsInput) => {
      const limit = input.limit ?? 10;
      const scoped = getScopedPosts(input, mutablePosts);
      const startIndex = resolveCursorStartIndex(scoped, input.cursor);
      const items = scoped.slice(startIndex, startIndex + limit);
      const hasNext = startIndex + limit < scoped.length;

      return {
        ok: true,
        data: {
          items,
          hasNext,
          nextCursor: hasNext && items.length > 0 ? items[items.length - 1].id : null,
        },
      };
    });

    getPostActionsMock().setFavoriteAction.mockImplementation(
      async ({ postId, favorite }: { postId: string; favorite: boolean }) => {
        const target = mutablePosts.find((post) => post.id === postId);
        if (!target) {
          return {
            ok: false,
            error: {
              code: "NOT_FOUND",
              message: "対象が見つかりません",
            },
          };
        }

        target.favorite = favorite;

        return {
          ok: true,
          data: { postId: target.id, favorite: target.favorite },
        };
      }
    );

    getPostActionsMock().createPostAction.mockImplementation(
      async ({
        mode,
        title,
        content,
      }: {
        mode: "memo" | "note";
        title?: string;
        content: PostRecord["content"];
      }) => {
        const max = mutablePosts.reduce((currentMax, post) => {
          const match = /^post-(\d+)$/.exec(post.id);
          if (!match) {
            return currentMax;
          }
          const value = Number.parseInt(match[1], 10);
          return Number.isNaN(value) ? currentMax : Math.max(currentMax, value);
        }, 0);

        const created: PostRecord = {
          id: `post-${`${max + 1}`.padStart(3, "0")}`,
          mode,
          title: mode === "note" ? title?.trim() || undefined : undefined,
          content,
          contentText: extractContentText(content, mode),
          favorite: false,
          createdAt: "2026-02-17 10:00",
        };
        mutablePosts = [created, ...mutablePosts];
        return { ok: true, data: created };
      }
    );

    getPostActionsMock().updatePostAction.mockImplementation(
      async ({
        postId,
        title,
        content,
      }: {
        postId: string;
        title?: string;
        content: PostRecord["content"];
      }) => {
        const target = mutablePosts.find((post) => post.id === postId);
        if (!target) {
          return {
            ok: false,
            error: {
              code: "NOT_FOUND",
              message: "対象が見つかりません",
            },
          };
        }

        target.content = content;
        target.contentText = extractContentText(content, target.mode);
        target.title = target.mode === "note" ? title?.trim() || undefined : undefined;

        return {
          ok: true,
          data: { ...target },
        };
      }
    );

    getPostActionsMock().moveToTrashAction.mockImplementation(async ({ postId }: { postId: string }) => {
      const target = mutablePosts.find((post) => post.id === postId);
      if (!target) {
        return {
          ok: false,
          error: {
            code: "NOT_FOUND",
            message: "対象が見つかりません",
          },
        };
      }

      target.trashedAt = target.trashedAt ?? "2026-02-17 10:01";
      return { ok: true, data: null };
    });

    getPostActionsMock().restoreFromTrashAction.mockImplementation(
      async ({ postId }: { postId: string }) => {
        const target = mutablePosts.find((post) => post.id === postId);
        if (!target) {
          return {
            ok: false,
            error: {
              code: "NOT_FOUND",
              message: "対象が見つかりません",
            },
          };
        }

        target.trashedAt = undefined;
        return { ok: true, data: null };
      }
    );

    getPostActionsMock().deleteTrashPostsAction.mockImplementation(
      async ({ postIds }: { postIds: string[] }) => {
        const ids = Array.from(new Set(postIds));
        const targets = ids
          .map((postId) => mutablePosts.find((post) => post.id === postId))
          .filter((post): post is PostRecord => Boolean(post));

        if (targets.length !== ids.length || targets.some((post) => typeof post.trashedAt === "undefined")) {
          return {
            ok: false,
            error: {
              code: "NOT_FOUND",
              message: "対象が見つかりません",
            },
          };
        }

        const deleteSet = new Set(ids);
        mutablePosts = mutablePosts.filter((post) => !deleteSet.has(post.id));
        return {
          ok: true,
          data: {
            deletedPostIds: ids,
          },
        };
      }
    );
  });

  it("replaces missing view query with view=memo on initial render", async () => {
    renderAuthedScreen();

    expect(getNavigationMock().__mockNavigation.getReplaceMock()).toHaveBeenCalledWith(
      "/?view=memo"
    );

    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledWith({
        view: "memo",
        favoriteOnly: false,
        limit: 10,
      });
    });

    expect(screen.getByRole("heading", { level: 2, name: "メモ" })).toBeInTheDocument();
  });

  it("logs out with authjs, runs cleanup, and navigates to returned url", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen({ authMode: "authjs" });

    await user.click(screen.getByRole("button", { name: "ユーザーメニュー" }));
    await user.click(screen.getByRole("button", { name: "ログアウト" }));

    await waitFor(() => {
      expect(getAuthClientMock().signOutToRoot).toHaveBeenCalledTimes(1);
    });
    expect(getLogoutCleanupMock().cleanupAfterLogout).toHaveBeenCalledTimes(1);
    expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenCalledWith("/");
  });

  it("shows error and skips cleanup when authjs logout fails", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    getAuthClientMock().signOutToRoot.mockRejectedValueOnce(new Error("logout failed"));

    renderAuthedScreen({ authMode: "authjs" });

    await user.click(screen.getByRole("button", { name: "ユーザーメニュー" }));
    await user.click(screen.getByRole("button", { name: "ログアウト" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("logout failed");
    });
    expect(getLogoutCleanupMock().cleanupAfterLogout).not.toHaveBeenCalled();
  });

  it("logs out in stub mode without signOut and navigates to root", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo&stubAuth=1");

    renderAuthedScreen({ authMode: "stub" });

    await user.click(screen.getByRole("button", { name: "ユーザーメニュー" }));
    await user.click(screen.getByRole("button", { name: "ログアウト" }));

    await waitFor(() => {
      expect(getLogoutCleanupMock().cleanupAfterLogout).toHaveBeenCalledTimes(1);
    });
    expect(getAuthClientMock().signOutToRoot).not.toHaveBeenCalled();
    expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenCalledWith("/");
  });

  it("does not replace for already-valid query even when key order is non-canonical", async () => {
    getNavigationMock().__mockNavigation.setQuery("view=note&stubAuth=1&favoriteNote");

    renderAuthedScreen();

    expect(getNavigationMock().__mockNavigation.getReplaceMock()).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledWith({
        view: "note",
        favoriteOnly: true,
        limit: 10,
      });
    });

    expect(screen.getByRole("heading", { level: 2, name: "ノート" })).toBeInTheDocument();
  });

  it("pushes next query while preserving unknown keys", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("stubAuth=1&foo=bar&view=memo&favoriteMemo");

    renderAuthedScreen();

    await user.click(screen.getByRole("button", { name: "ノート" }));

    expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenCalledWith(
      "/?stubAuth=1&foo=bar&view=note&favoriteMemo="
    );

    await user.click(screen.getByRole("button", { name: "ごみ箱" }));

    expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenLastCalledWith(
      "/?stubAuth=1&foo=bar&view=trash&favoriteMemo="
    );
  });

  it("updates mode button active state immediately before delayed URL sync", async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    getNavigationMock().__mockNavigation.setPushDelayMs(200);
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    try {
      renderAuthedScreen();

      const memoButton = screen.getByRole("button", { name: "メモ" });
      const noteButton = screen.getByRole("button", { name: "ノート" });
      expect(memoButton).toHaveAttribute("aria-pressed", "true");
      expect(noteButton).toHaveAttribute("aria-pressed", "false");

      await user.click(noteButton);

      expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenCalledWith("/?view=note");
      expect(noteButton).toHaveAttribute("aria-pressed", "true");
      expect(memoButton).toHaveAttribute("aria-pressed", "false");

      act(() => {
        jest.advanceTimersByTime(200);
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it("rolls back optimistic mode state when URL sync does not complete", async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    getNavigationMock().__mockNavigation.setPushSyncEnabled(false);
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    try {
      renderAuthedScreen();

      const memoButton = screen.getByRole("button", { name: "メモ" });
      const noteButton = screen.getByRole("button", { name: "ノート" });

      await user.click(noteButton);
      expect(noteButton).toHaveAttribute("aria-pressed", "true");
      expect(memoButton).toHaveAttribute("aria-pressed", "false");

      act(() => {
        jest.advanceTimersByTime(4001);
      });

      expect(memoButton).toHaveAttribute("aria-pressed", "true");
      expect(noteButton).toHaveAttribute("aria-pressed", "false");
      expect(toast.error).toHaveBeenCalledWith("画面の切り替えに失敗しました。もう一度お試しください。");
    } finally {
      jest.useRealTimers();
    }
  });

  it("shows error toast and keeps current mode when mode navigation throws synchronously", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    const pushMock = getNavigationMock().__mockNavigation.getPushMock();
    pushMock.mockImplementationOnce(() => {
      throw new Error("navigation failed");
    });

    renderAuthedScreen();

    const memoButton = screen.getByRole("button", { name: "メモ" });
    const noteButton = screen.getByRole("button", { name: "ノート" });

    await user.click(noteButton);

    expect(pushMock).toHaveBeenCalledWith("/?view=note");
    expect(memoButton).toHaveAttribute("aria-pressed", "true");
    expect(noteButton).toHaveAttribute("aria-pressed", "false");
    expect(toast.error).toHaveBeenCalledWith("navigation failed");
  });

  it("shows fallback toast and keeps current mode when trash navigation throws non-error", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    const pushMock = getNavigationMock().__mockNavigation.getPushMock();
    pushMock.mockImplementationOnce(() => {
      throw "unknown";
    });

    renderAuthedScreen();

    const memoButton = screen.getByRole("button", { name: "メモ" });
    const trashButton = screen.getByRole("button", { name: "ごみ箱" });

    await user.click(trashButton);

    expect(pushMock).toHaveBeenCalledWith("/?view=trash");
    expect(memoButton).toHaveAttribute("aria-pressed", "true");
    expect(trashButton).toHaveAttribute("aria-pressed", "false");
    expect(toast.error).toHaveBeenCalledWith(
      "画面の切り替えに失敗しました。もう一度お試しください。"
    );
  });

  it("calls listPostsAction when view changes and ignores favorite in trash", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note&favoriteNote");

    renderAuthedScreen();

    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledWith({
        view: "note",
        favoriteOnly: true,
        limit: 10,
      });
    });

    await user.click(screen.getByRole("button", { name: "ごみ箱" }));

    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledWith({
        view: "trash",
        favoriteOnly: false,
        limit: 10,
      });
    });
  });

  it("restores memo scroll position when returning from note via browser back", async () => {
    const user = userEvent.setup();
    await act(async () => {
      getNavigationMock().__mockNavigation.setQuery("view=memo");
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: 480,
    });

    renderAuthedScreen();

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    await user.click(screen.getByRole("button", { name: "ノート" }));

    await waitFor(() => {
      expect(sessionStorage.getItem("mono-log:scroll:v1:stub:memo:0")).toBe("480");
    });

    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: 0,
    });

    await act(async () => {
      getNavigationMock().__mockNavigation.setQuery("view=memo");
    });

    await waitFor(() => {
      expect(window.scrollTo).toHaveBeenCalledWith({ top: 480, left: 0, behavior: "auto" });
    });
  });

  it("does not overwrite saved memo scroll position with 0 during popstate navigation", async () => {
    const user = userEvent.setup();
    await act(async () => {
      getNavigationMock().__mockNavigation.setQuery("view=memo");
    });

    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: 640,
    });

    renderAuthedScreen();
    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    await user.click(screen.getByRole("button", { name: "ノート" }));

    await waitFor(() => {
      expect(sessionStorage.getItem("mono-log:scroll:v1:stub:memo:0")).toBe("640");
    });

    window.dispatchEvent(new PopStateEvent("popstate"));

    Object.defineProperty(window, "scrollY", {
      configurable: true,
      writable: true,
      value: 0,
    });

    await act(async () => {
      getNavigationMock().__mockNavigation.setQuery("view=memo");
    });

    await waitFor(() => {
      expect(sessionStorage.getItem("mono-log:scroll:v1:stub:memo:0")).toBe("640");
    });
  });

  it("does not auto-retry next-page fetch after next-page error until user retries", async () => {
    const user = userEvent.setup();
    const originalIntersectionObserver = global.IntersectionObserver;
    const observerInstances: Array<{
      callback: IntersectionObserverCallback;
      isActive: boolean;
    }> = [];

    class TestIntersectionObserver implements IntersectionObserver {
      readonly root: Element | null = null;
      readonly rootMargin = "";
      readonly thresholds: ReadonlyArray<number> = [];
      private readonly index: number;

      constructor(callback: IntersectionObserverCallback) {
        observerInstances.push({
          callback,
          isActive: false,
        });
        this.index = observerInstances.length - 1;
      }

      observe() {
        observerInstances[this.index].isActive = true;
      }

      unobserve() {
        observerInstances[this.index].isActive = false;
      }

      disconnect() {
        observerInstances[this.index].isActive = false;
      }

      takeRecords() {
        return [];
      }
    }

    global.IntersectionObserver =
      TestIntersectionObserver as unknown as typeof IntersectionObserver;

    try {
      getNavigationMock().__mockNavigation.setQuery("view=memo");
      mutablePosts = Array.from({ length: 12 }, (_, index) => ({
        id: `post-${`${index + 100}`.padStart(3, "0")}`,
        mode: "memo",
        content: createDocFromPlainText(`memo-${index}`),
        contentText: `memo-${index}`,
        favorite: false,
        createdAt: `2026-02-${`${18 - Math.floor(index / 6)}`.padStart(2, "0")} ${`${23 - (index % 6)}`.padStart(2, "0")}:00`,
      }));

      getPostActionsMock().listPostsAction.mockImplementation(async (input: ListPostsInput) => {
        const limit = input.limit ?? 10;
        const scoped = getScopedPosts(input, mutablePosts);
        const startIndex = resolveCursorStartIndex(scoped, input.cursor);
        const items = scoped.slice(startIndex, startIndex + limit);
        const hasNext = startIndex + limit < scoped.length;

        if (typeof input.cursor !== "undefined") {
          return {
            ok: false,
            error: {
              code: "INTERNAL_ERROR",
              message: "追加取得に失敗しました",
            },
          };
        }

        return {
          ok: true,
          data: {
            items,
            hasNext,
            nextCursor: hasNext && items.length > 0 ? items[items.length - 1].id : null,
          },
        };
      });

      renderAuthedScreen();

      await screen.findByText("memo-0");
      await screen.findByTestId("posts-load-more-sentinel");
      await waitFor(() => {
        expect(observerInstances.some((instance) => instance.isActive)).toBe(true);
      });

      const triggerIntersection = () => {
        const activeCallbacks = observerInstances
          .filter((instance) => instance.isActive)
          .map((instance) => instance.callback);
        for (const callback of activeCallbacks) {
          callback(
            [
              {
                isIntersecting: true,
              } as IntersectionObserverEntry,
            ],
            {} as IntersectionObserver
          );
        }
      };

      triggerIntersection();
      await waitFor(() => {
        expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);
      });
      expect(screen.getByRole("button", { name: "追加取得を再試行" })).toBeInTheDocument();

      triggerIntersection();
      await new Promise((resolve) => {
        setTimeout(resolve, 20);
      });
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);

      const requests = getPostActionsMock().listPostsAction.mock.calls;
      const failedCursor = requests[1][0].cursor;
      expect(failedCursor).toBe("post-109");
      await user.click(screen.getByRole("button", { name: "追加取得を再試行" }));
      await waitFor(() => {
        expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(3);
      });
      expect(requests[2][0].cursor).toBe(failedCursor);
    } finally {
      global.IntersectionObserver = originalIntersectionObserver;
    }
  });

  it("calls setFavoriteAction and updates the current list", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");

    const memoCard = screen.getByText("買い物メモ: 牛乳、パン、トマト").closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "お気に入り" }));

    await waitFor(() => {
      expect(getPostActionsMock().setFavoriteAction).toHaveBeenCalledWith({
        postId: "post-001",
        favorite: true,
      });
    });
  });

  it("does not refetch when toggling favorite filter between already-cached conditions", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: false }));
    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);
      expect(getPostActionsMock().listPostsAction).toHaveBeenLastCalledWith({
        view: "memo",
        favoriteOnly: true,
        limit: 10,
      });
    });

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: true }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "お気に入り", pressed: false })).toBeInTheDocument();
    });
    expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: false }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "お気に入り", pressed: true })).toBeInTheDocument();
    });
    expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);
  });

  it("keeps favorite caches in sync when moving from favorite-off to favorite-on list", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: false }));
    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: "お気に入り", pressed: true })).toBeInTheDocument();
    });
    expect(screen.getByText("投稿がありません。")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: true }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "お気に入り", pressed: false })).toBeInTheDocument();
    });
    expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);

    const nonFavoriteMemoCard = screen.getByText("買い物メモ: 牛乳、パン、トマト").closest("article");
    if (!nonFavoriteMemoCard) {
      throw new Error("non-favorite memo card not found");
    }

    await user.click(within(nonFavoriteMemoCard).getByRole("button", { name: "お気に入り" }));
    await waitFor(() => {
      expect(getPostActionsMock().setFavoriteAction).toHaveBeenCalledWith({
        postId: "post-001",
        favorite: true,
      });
    });

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: false }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "お気に入り", pressed: true })).toBeInTheDocument();
    });
    expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);
    const syncedCard = screen.getByText("買い物メモ: 牛乳、パン、トマト").closest("article");
    if (!syncedCard) {
      throw new Error("synced memo card not found");
    }
    const syncedFavoriteButton = within(syncedCard).getByRole("button", { name: "お気に入り" });
    const syncedFavoriteIcon = syncedFavoriteButton.querySelector("svg");
    if (!syncedFavoriteIcon) {
      throw new Error("favorite icon not found");
    }
    expect(syncedFavoriteIcon.className.baseVal).toContain("fill-amber-400");
  });

  it("keeps favorite caches in sync when moving from favorite-on to favorite-off list", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    await screen.findByText(/今日の学び/);
    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: false }));
    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: "お気に入り", pressed: true })).toBeInTheDocument();
    });

    const noteCard = screen.getByText(/今日の学び/).closest("article");
    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "お気に入り" }));
    await waitFor(() => {
      expect(getPostActionsMock().setFavoriteAction).toHaveBeenCalledWith({
        postId: "post-002",
        favorite: false,
      });
    });
    expect(screen.getByText("投稿がありません。")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: true }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "お気に入り", pressed: false })).toBeInTheDocument();
    });
    const syncedCard = screen.getByText(/今日の学び/).closest("article");
    if (!syncedCard) {
      throw new Error("synced note card not found");
    }
    const syncedFavoriteButton = within(syncedCard).getByRole("button", { name: "お気に入り" });
    const syncedFavoriteIcon = syncedFavoriteButton.querySelector("svg");
    if (!syncedFavoriteIcon) {
      throw new Error("favorite icon not found");
    }
    expect(syncedFavoriteIcon.className.baseVal).not.toContain("fill-amber-400");
    expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);
  });

  it("falls back to invalidation when related caches are not found", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    const { queryClient } = renderAuthedScreen();
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(1);
    });
    const setQueryDataSpy = jest
      .spyOn(queryClient, "setQueryData")
      .mockImplementation((_, updater) => {
        if (typeof updater === "function") {
          (updater as (current: unknown) => unknown)(undefined);
        }
        return undefined;
      });

    getPostActionsMock().setFavoriteAction.mockImplementationOnce(
      async ({ postId, favorite }: { postId: string; favorite: boolean }) => {
        const target = mutablePosts.find((post) => post.id === postId);
        if (!target) {
          return {
            ok: false,
            error: {
              code: "NOT_FOUND",
              message: "対象が見つかりません",
            },
          };
        }

        target.favorite = favorite;
        return {
          ok: true,
          data: { postId: target.id, favorite: target.favorite },
        };
      }
    );

    const memoCard = screen.getByText("買い物メモ: 牛乳、パン、トマト").closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "お気に入り" }));

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["posts", { view: "memo", favoriteOnly: false, actorScope: "stub" }],
        exact: true,
      });
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["posts", { view: "memo", favoriteOnly: true, actorScope: "stub" }],
        exact: true,
      });
    });
    setQueryDataSpy.mockRestore();
  });

  it("invalidates mode caches when target disappears before favorite response", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    const { queryClient } = renderAuthedScreen();
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");

    let resolveFavorite: (value: {
      ok: true;
      data: { postId: string; favorite: boolean };
    }) => void = () => {
      throw new Error("favorite resolver not set");
    };
    getPostActionsMock().setFavoriteAction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFavorite = resolve as (value: {
            ok: true;
            data: { postId: string; favorite: boolean };
          }) => void;
        })
    );

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    const memoCard = screen.getByText("買い物メモ: 牛乳、パン、トマト").closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "お気に入り" }));
    await waitFor(() => {
      expect(getPostActionsMock().setFavoriteAction).toHaveBeenCalledWith({
        postId: "post-001",
        favorite: true,
      });
    });

    const emptyData = {
      pageParams: [undefined],
      pages: [
        {
          items: [],
          hasNext: false,
          nextCursor: null,
        },
      ],
    };
    queryClient.setQueryData(
      ["posts", { view: "memo", favoriteOnly: false, actorScope: "stub" }],
      emptyData
    );
    queryClient.setQueryData(
      ["posts", { view: "memo", favoriteOnly: true, actorScope: "stub" }],
      emptyData
    );
    const movedTarget = mutablePosts.find((post) => post.id === "post-001");
    if (!movedTarget) {
      throw new Error("target post not found");
    }
    movedTarget.trashedAt = "2026-02-17 10:01";

    await act(async () => {
      resolveFavorite({
        ok: true,
        data: { postId: "post-001", favorite: true },
      });
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["posts", { view: "memo", favoriteOnly: false, actorScope: "stub" }],
        exact: true,
      });
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["posts", { view: "memo", favoriteOnly: true, actorScope: "stub" }],
        exact: true,
      });
    });

    const memoDefault = queryClient.getQueryData<{
      pages: Array<{ items: PostRecord[] }>;
    }>(["posts", { view: "memo", favoriteOnly: false, actorScope: "stub" }]);
    const memoDefaultIds = memoDefault?.pages.flatMap((page) => page.items.map((item) => item.id)) ?? [];
    expect(memoDefaultIds).not.toContain("post-001");
  });

  it("does not update note cache when toggling memo favorite", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    const { queryClient } = renderAuthedScreen();
    await screen.findByText("買い物メモ: 牛乳、パン、トマト");

    queryClient.setQueryData(
      ["posts", { view: "note", favoriteOnly: false, actorScope: "stub" }],
      {
        pageParams: [undefined],
        pages: [
          {
            items: [],
            hasNext: false,
            nextCursor: null,
          },
        ],
      }
    );
    const setQueryDataSpy = jest.spyOn(queryClient, "setQueryData");

    const memoCard = screen.getByText("買い物メモ: 牛乳、パン、トマト").closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "お気に入り" }));
    await waitFor(() => {
      expect(getPostActionsMock().setFavoriteAction).toHaveBeenCalledWith({
        postId: "post-001",
        favorite: true,
      });
    });

    const calledKeys = setQueryDataSpy.mock.calls
      .map(([key]) => key)
      .filter((key) => Array.isArray(key)) as Array<Array<unknown>>;
    expect(
      calledKeys.some(
        (key) =>
          key[0] === "posts" &&
          key[1] &&
          typeof key[1] === "object" &&
          (key[1] as { view?: unknown }).view === "note"
      )
    ).toBe(false);
  });

  it("removes an item immediately when unfavoriting in favorite-only mode", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note&favoriteNote");

    renderAuthedScreen();

    await screen.findByText(/今日の学び/);
    const noteContent = screen
      .getAllByTestId("post-content")
      .find((element) => element.textContent?.includes("今日の学び"));
    const noteCard = noteContent?.closest("article");
    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "お気に入り" }));

    await waitFor(() => {
      expect(getPostActionsMock().setFavoriteAction).toHaveBeenCalledWith({
        postId: "post-002",
        favorite: false,
      });
    });

    expect(screen.queryByText(/今日の学び/)).not.toBeInTheDocument();
    expect(screen.getByText("投稿がありません。")).toBeInTheDocument();
  });

  it("updates favorite button visual state and aria-pressed", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();
    await screen.findByText("買い物メモ: 牛乳、パン、トマト");

    const favoriteButtonOff = screen.getByRole("button", { name: "お気に入り", pressed: false });
    expect(favoriteButtonOff.className).not.toContain("border-amber-400");
    const offIcon = favoriteButtonOff.querySelector("svg");
    if (!offIcon) {
      throw new Error("favorite icon not found");
    }
    expect(offIcon.className.baseVal).not.toContain("fill-amber-400");

    await user.click(favoriteButtonOff);
    const favoriteButtonOn = await screen.findByRole("button", { name: "お気に入り", pressed: true });
    expect(favoriteButtonOn.className).toContain("border-amber-400");
    const onIcon = favoriteButtonOn.querySelector("svg");
    if (!onIcon) {
      throw new Error("favorite icon not found");
    }
    expect(onIcon.className.baseVal).toContain("fill-amber-400");
  });

  it("does not render favorite filter button in trash view", async () => {
    getNavigationMock().__mockNavigation.setQuery("view=trash");

    renderAuthedScreen();
    await screen.findByText("破棄候補メモ: 先週の打ち合わせメモ");

    expect(screen.queryByRole("button", { name: "お気に入り" })).not.toBeInTheDocument();
  });

  it("does not show previous view data while waiting for the next view response", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    getPostActionsMock().listPostsAction.mockImplementation(async (input: ListPostsInput) => {
      const limit = input.limit ?? 10;
      const scoped = getScopedPosts(input, mutablePosts);
      const startIndex = resolveCursorStartIndex(scoped, input.cursor);
      const items = scoped.slice(startIndex, startIndex + limit);
      const hasNext = startIndex + limit < scoped.length;

      if (input.view === "note") {
        await new Promise((resolve) => {
          setTimeout(resolve, 60);
        });
      }

      return {
        ok: true,
        data: {
          items,
          hasNext,
          nextCursor: hasNext && items.length > 0 ? items[items.length - 1].id : null,
        },
      };
    });

    renderAuthedScreen();

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    await user.click(screen.getByRole("button", { name: "ノート" }));

    expect(screen.queryByText("買い物メモ: 牛乳、パン、トマト")).not.toBeInTheDocument();
    expect(screen.getByText("読み込み中")).toBeInTheDocument();

    await screen.findByText(/今日の学び/);
  });

  it("shows explicit NOT_IMPLEMENTED error message on screen", async () => {
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    getPostActionsMock().listPostsAction.mockResolvedValue({
      ok: false,
      error: {
        code: "NOT_IMPLEMENTED",
        message: "現在この環境では投稿機能を利用できません。",
      },
    });

    renderAuthedScreen();

    expect(await screen.findByText("現在この環境では投稿機能を利用できません。")).toBeInTheDocument();
    expect(screen.queryByText("投稿がありません。")).not.toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("現在この環境では投稿機能を利用できません。");
  });

  it("retries initial load when retry button is clicked", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    getPostActionsMock().listPostsAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "初回取得に失敗しました",
      },
    });

    renderAuthedScreen();

    expect(await screen.findByText("初回取得に失敗しました")).toBeInTheDocument();
    expect(screen.queryByText("買い物メモ: 牛乳、パン、トマト")).not.toBeInTheDocument();
    const retryButton = screen.getByRole("button", { name: "再試行" });

    await user.click(retryButton);

    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText("買い物メモ: 牛乳、パン、トマト")).toBeInTheDocument();
    expect(screen.queryByText("初回取得に失敗しました")).not.toBeInTheDocument();
  });

  it("restores trash item through restoreFromTrashAction", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");

    renderAuthedScreen();

    const restoreButtons = await screen.findAllByRole("button", { name: "復元" });

    await user.click(restoreButtons[0]);

    expect(getPostActionsMock().restoreFromTrashAction).toHaveBeenCalledWith({
      postId: "trash-001",
    });
    expect(toast).toHaveBeenCalledWith("投稿を復元しました");
  });

  it("keeps trash item visible and shows error when restoreFromTrashAction fails", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    getPostActionsMock().restoreFromTrashAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: "対象が見つかりません",
      },
    });

    renderAuthedScreen();

    const restoreButtons = await screen.findAllByRole("button", { name: "復元" });
    await user.click(restoreButtons[0]);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("対象が見つかりません");
    });
    expect(screen.getByText("破棄候補メモ: 先週の打ち合わせメモ")).toBeInTheDocument();
  });

  it("deletes trash row immediately on permanent delete", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");

    renderAuthedScreen();

    await screen.findByText("破棄候補メモ: 先週の打ち合わせメモ");
    const deleteButtons = await screen.findAllByRole("button", { name: "完全に削除" });
    await user.click(deleteButtons[0]);

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(getPostActionsMock().deleteTrashPostsAction).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(getPostActionsMock().deleteTrashPostsAction).toHaveBeenCalledWith({
        postIds: ["trash-001"],
      });
    });
    expect(toast).toHaveBeenCalledWith("投稿を完全に削除しました");
    expect(screen.queryByText("破棄候補メモ: 先週の打ち合わせメモ")).not.toBeInTheDocument();
  });

  it("retries row permanent delete after failure", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    getPostActionsMock().deleteTrashPostsAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "削除に失敗しました",
      },
    });

    renderAuthedScreen();

    await screen.findByText("破棄候補メモ: 先週の打ち合わせメモ");
    const deleteButtons = await screen.findAllByRole("button", { name: "完全に削除" });

    await user.click(deleteButtons[0]);
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("削除に失敗しました");
    });
    expect(screen.getByText("破棄候補メモ: 先週の打ち合わせメモ")).toBeInTheDocument();

    await user.click(deleteButtons[0]);
    await waitFor(() => {
      expect(getPostActionsMock().deleteTrashPostsAction).toHaveBeenCalledTimes(2);
    });
    expect(toast).toHaveBeenCalledWith("投稿を完全に削除しました");
    expect(screen.queryByText("破棄候補メモ: 先週の打ち合わせメモ")).not.toBeInTheDocument();
  });

  it("creates a memo post and updates the list immediately", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    await user.type(screen.getByLabelText("メモ本文"), "新規メモ");
    await user.click(screen.getByRole("button", { name: "保存する" }));

    await waitFor(() => {
      expect(getPostActionsMock().createPostAction).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText("新規メモ")).toBeInTheDocument();
    expect(screen.getByText("打ち合わせは金曜 14:00 から")).toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith("保存しました");
  });

  it("keeps memo order consistent between immediate insert and refetch", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    getPostActionsMock().createPostAction.mockImplementationOnce(
      async ({
        mode,
        title,
        content,
      }: {
        mode: "memo" | "note";
        title?: string;
        content: PostRecord["content"];
      }) => {
        const created: PostRecord = {
          id: "post-000",
          mode,
          title: mode === "note" ? title?.trim() || undefined : undefined,
          content,
          contentText: extractContentText(content, mode),
          favorite: false,
          createdAt: "2026-02-08 09:12",
          createdAtEpochMs: Date.UTC(2026, 1, 8, 0, 12, 30),
        };
        mutablePosts = [created, ...mutablePosts];
        return { ok: true, data: created };
      }
    );

    const { container } = renderAuthedScreen();

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    await user.type(screen.getByLabelText("メモ本文"), "同分ソート検証メモ");
    await user.click(screen.getByRole("button", { name: "保存する" }));

    await waitFor(() => {
      expect(getPostActionsMock().createPostAction).toHaveBeenCalledTimes(1);
    });
    await screen.findByText("同分ソート検証メモ");

    const immediateOrder = getRenderedPostIds(container);
    expect(immediateOrder[0]).toBe("post-000");

    await user.click(screen.getByRole("button", { name: "ノート" }));
    await user.click(screen.getByRole("button", { name: "メモ" }));

    await screen.findByText("同分ソート検証メモ");
    const refetchedOrder = getRenderedPostIds(container);

    expect(refetchedOrder).toEqual(immediateOrder);
  });

  it("keeps memo draft and shows error when createPostAction fails", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    getPostActionsMock().createPostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "内容は最大280文字までです",
      },
    });

    renderAuthedScreen();

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    const input = screen.getByLabelText("メモ本文");
    await user.type(input, "失敗するメモ");
    await user.click(screen.getByRole("button", { name: "保存する" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("内容は最大280文字までです");
    });
    expect(input).toHaveValue("失敗するメモ");
  });

  it("updates memo inline edit and reflects the new content", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    const memoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "編集" }));
    const input = within(memoCard).getByLabelText("メモ本文");
    await user.clear(input);
    await user.type(input, "更新後のメモ");
    await user.click(within(memoCard).getByRole("button", { name: "更新する" }));

    await waitFor(() => {
      expect(getPostActionsMock().updatePostAction).toHaveBeenCalledWith(
        expect.objectContaining({
          postId: "post-001",
        })
      );
    });
    expect(screen.getByText("更新後のメモ")).toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith("更新しました");
  });

  it("keeps memo inline edit open and shows error when updatePostAction fails", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    getPostActionsMock().updatePostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "内容は最大280文字までです",
      },
    });

    renderAuthedScreen();

    const memoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "編集" }));
    const input = within(memoCard).getByLabelText("メモ本文");
    await user.clear(input);
    await user.type(input, "失敗する更新");
    await user.click(within(memoCard).getByRole("button", { name: "更新する" }));

    await waitFor(() => {
      expect(getPostActionsMock().updatePostAction).toHaveBeenCalledWith(
        expect.objectContaining({
          postId: "post-001",
        })
      );
    });
    expect(toast.error).toHaveBeenCalledWith("内容は最大280文字までです");
    expect(within(memoCard).getByRole("button", { name: "更新する" })).toBeInTheDocument();
    expect(input).toHaveValue("失敗する更新");
  });

  it.each([
    { code: "FORBIDDEN", message: "操作権限がありません" },
    { code: "NOT_FOUND", message: "対象が見つかりません" },
    { code: "INTERNAL_ERROR", message: "サーバーエラーが発生しました" },
  ])("keeps memo edit state on $code error", async ({ code, message }) => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    getPostActionsMock().updatePostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code,
        message,
      },
    });

    renderAuthedScreen();

    const memoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "編集" }));
    const input = within(memoCard).getByLabelText("メモ本文");
    await user.clear(input);
    await user.type(input, `${code}時に保持される入力`);

    const pushMock = getNavigationMock().__mockNavigation.getPushMock();
    const replaceMock = getNavigationMock().__mockNavigation.getReplaceMock();
    const pushCountBefore = pushMock.mock.calls.length;
    const replaceCountBefore = replaceMock.mock.calls.length;

    await user.click(within(memoCard).getByRole("button", { name: "更新する" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(message);
    });
    expect(within(memoCard).getByRole("button", { name: "更新する" })).toBeInTheDocument();
    expect(input).toHaveValue(`${code}時に保持される入力`);
    expect(pushMock).toHaveBeenCalledTimes(pushCountBefore);
    expect(replaceMock).toHaveBeenCalledTimes(replaceCountBefore);
  });

  it("keeps note edit modal open and shows error when updatePostAction fails", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");
    getPostActionsMock().updatePostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "入力内容に不備があります",
      },
    });

    renderAuthedScreen();

    const noteCard = await findTodayLearningNoteCard();
    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "編集" }));
    await user.click(screen.getByRole("button", { name: "更新する" }));

    await waitFor(() => {
      expect(getPostActionsMock().updatePostAction).toHaveBeenCalledWith(
        expect.objectContaining({
          postId: "post-002",
        })
      );
    });
    expect(toast.error).toHaveBeenCalledWith("入力内容に不備があります");
    expect(screen.getByRole("button", { name: "更新する" })).toBeInTheDocument();
  });

  it("moves a post to trash and removes it from the active list immediately", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    const memoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "削除" }));

    await waitFor(() => {
      expect(getPostActionsMock().moveToTrashAction).toHaveBeenCalledWith({
        postId: "post-001",
      });
    });
    expect(screen.queryByText("買い物メモ: 牛乳、パン、トマト")).not.toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith("投稿を削除しました");
  });

  it("updates cached trash list on moveToTrash without refetching lists", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");

    renderAuthedScreen();

    await screen.findByText("破棄候補メモ: 先週の打ち合わせメモ");
    await user.click(screen.getByRole("button", { name: "メモ" }));
    await screen.findByText("買い物メモ: 牛乳、パン、トマト");

    const listCallCountBeforeDelete = getPostActionsMock().listPostsAction.mock.calls.length;
    const memoCard = screen.getByText("買い物メモ: 牛乳、パン、トマト").closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "削除" }));
    await waitFor(() => {
      expect(getPostActionsMock().moveToTrashAction).toHaveBeenCalledWith({
        postId: "post-001",
      });
    });
    expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(listCallCountBeforeDelete);

    await user.click(screen.getByRole("button", { name: "ごみ箱" }));
    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(listCallCountBeforeDelete);
    });
    expect(screen.getByText("買い物メモ: 牛乳、パン、トマト")).toBeInTheDocument();
  });

  it("keeps list item visible and shows error when moveToTrashAction fails", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    getPostActionsMock().moveToTrashAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: "対象が見つかりません",
      },
    });

    renderAuthedScreen();

    const memoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "削除" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("対象が見つかりません");
    });
    expect(screen.getByText("買い物メモ: 牛乳、パン、トマト")).toBeInTheDocument();
  });

  it("shows bulk actions and updates selected count from row checkbox", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");

    renderAuthedScreen();

    await screen.findByRole("checkbox", { name: "trash-001を選択" });
    expect(screen.getByRole("button", { name: "選択した投稿を完全に削除" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "ごみ箱を空にする" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "trash-001を選択" }));

    expect(screen.getByText("1件選択中")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "選択した投稿を完全に削除" })).toBeEnabled();
  });

  it("toggles all visible trash post selections", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");

    renderAuthedScreen();

    await screen.findByRole("checkbox", { name: "trash-001を選択" });

    await user.click(screen.getByRole("checkbox", { name: "表示中の投稿を選択" }));

    expect(screen.getByText("3件選択中")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "選択した投稿を完全に削除" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "ごみ箱を空にする" })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "選択を解除" })).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "選択を解除" }));

    expect(screen.queryByText("3件選択中")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "選択した投稿を完全に削除" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "ごみ箱を空にする" })).not.toBeInTheDocument();
    expect(screen.getByText("表示中の投稿を選択")).toBeInTheDocument();
  });

  function mockLoadMoreObserver() {
    const originalObserver = global.IntersectionObserver;
    const observe = jest.fn();
    const observer = jest.fn((callback: IntersectionObserverCallback) => ({
      observe: () => observe(callback),
      disconnect: jest.fn(),
      unobserve: jest.fn(),
    }));
    global.IntersectionObserver = observer as unknown as typeof IntersectionObserver;
    return {
      async triggerLoadMore() {
        await waitFor(() => expect(observe).toHaveBeenCalled());
        const onIntersect = observe.mock.calls[observe.mock.calls.length - 1][0];
        act(() => onIntersect([{ isIntersecting: true }]));
      },
      restore() {
        global.IntersectionObserver = originalObserver;
      },
    };
  }

  it("keeps the trash cursor row when moving a memo before loading the next page", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    const { listPostsAction } = getPostActionsMock();
    const trash = mutablePosts.filter((post) => post.trashedAt);
    listPostsAction.mockResolvedValueOnce({
      ok: true,
      data: { items: trash.slice(0, 2), hasNext: true, nextCursor: "trash-002" },
    });
    const { triggerLoadMore, restore } = mockLoadMoreObserver();
    try {
      renderAuthedScreen();
      await screen.findByTestId("trash-post-card-trash-002");
      await user.click(screen.getByRole("button", { name: "メモ" }));
      const memo = await screen.findByTestId("post-card-post-001");
      await user.click(within(memo).getByRole("button", { name: "削除" }));
      await waitFor(() => expect(memo).not.toBeInTheDocument());

      await user.click(screen.getByRole("button", { name: "ごみ箱" }));
      await screen.findByTestId("trash-post-card-post-001");
      expect(screen.getByTestId("trash-post-card-trash-002")).toBeInTheDocument();
      expect(screen.queryByTestId("trash-post-card-trash-003")).not.toBeInTheDocument();
      await triggerLoadMore();
      await screen.findByTestId("trash-post-card-trash-003");
      const ids = screen.getAllByTestId(/^trash-post-card-/).map((card) => card.dataset.testid);
      expect(ids).toEqual([
        "trash-post-card-post-001",
        "trash-post-card-trash-001",
        "trash-post-card-trash-002",
        "trash-post-card-trash-003",
      ]);
      expect(listPostsAction).toHaveBeenLastCalledWith(
        expect.objectContaining({ view: "trash", cursor: "trash-002" })
      );
    } finally {
      restore();
    }
  });

  it("retains only selected rows still present after restoring a separate cursor row", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    const { listPostsAction, deleteTrashPostsAction } = getPostActionsMock();
    const trash = mutablePosts.filter((post) => post.trashedAt);
    const anchor = { ...trash[1], id: "trash-anchor" };
    mutablePosts.push(anchor);
    listPostsAction.mockResolvedValueOnce({
      ok: true,
      data: { items: [...trash.slice(0, 2), anchor], hasNext: true, nextCursor: anchor.id },
    });
    renderAuthedScreen();
    await user.click(await screen.findByRole("checkbox", { name: "trash-001を選択" }));
    await user.click(screen.getByRole("checkbox", { name: "trash-002を選択" }));
    mutablePosts = mutablePosts.filter((post) => post.id !== "trash-002");
    const card = screen.getByTestId("trash-post-card-trash-anchor");
    await user.click(within(card).getByRole("button", { name: "復元" }));

    expect(await screen.findByRole("checkbox", { name: "trash-003を選択" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "trash-001を選択" })).toBeChecked();
    expect(screen.getByText("1件選択中")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "選択した投稿を完全に削除" }));
    await user.click(screen.getByRole("button", { name: "完全に削除する" }));
    expect(deleteTrashPostsAction).toHaveBeenCalledWith({ postIds: ["trash-001"] });
  });

  it("reloads trash from the start after deleting every loaded row with more pages pending", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    const { listPostsAction, deleteTrashPostsAction } = getPostActionsMock();
    const trash = mutablePosts.filter((post) => post.trashedAt);
    listPostsAction.mockResolvedValueOnce({
      ok: true,
      data: { items: trash.slice(0, 2), hasNext: true, nextCursor: "trash-002" },
    });

    renderAuthedScreen();
    await screen.findByRole("checkbox", { name: "trash-002を選択" });
    expect(screen.queryByRole("checkbox", { name: "trash-003を選択" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "表示中の投稿を選択" }));
    await user.click(screen.getByRole("button", { name: "選択した投稿を完全に削除" }));
    await user.click(screen.getByRole("button", { name: "完全に削除する" }));

    expect(deleteTrashPostsAction).toHaveBeenCalledWith({ postIds: ["trash-001", "trash-002"] });
    expect(await screen.findByRole("checkbox", { name: "trash-003を選択" })).not.toBeChecked();
    expect(listPostsAction).toHaveBeenCalledTimes(2);
    expect(listPostsAction.mock.calls[1][0].cursor).toBeUndefined();
    expect(screen.queryByRole("button", { name: "追加取得を再試行" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "選択した投稿を完全に削除" })).toBeDisabled();
  });

  it("hides the empty state and retries from the start when refreshing trash after deletion fails", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    const { listPostsAction, deleteTrashPostsAction } = getPostActionsMock();
    const trash = mutablePosts.filter((post) => post.trashedAt);
    listPostsAction
      .mockResolvedValueOnce({
        ok: true,
        data: { items: trash.slice(0, 2), hasNext: true, nextCursor: "trash-002" },
      })
      .mockResolvedValueOnce({
        ok: false,
        error: { code: "INTERNAL_ERROR", message: "一覧の再取得に失敗しました" },
      });

    renderAuthedScreen();
    await screen.findByRole("checkbox", { name: "trash-002を選択" });
    await user.click(screen.getByRole("checkbox", { name: "表示中の投稿を選択" }));
    await user.click(screen.getByRole("button", { name: "選択した投稿を完全に削除" }));
    await user.click(screen.getByRole("button", { name: "完全に削除する" }));

    await screen.findByText("一覧の再取得に失敗しました");
    expect(screen.queryByText("投稿がありません。")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "追加取得を再試行" }));
    await screen.findByRole("checkbox", { name: "trash-003を選択" });
    expect(listPostsAction).toHaveBeenCalledTimes(3);
    expect(listPostsAction.mock.calls[2][0].cursor).toBeUndefined();
    expect(deleteTrashPostsAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("一覧の再取得に失敗しました")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "追加取得を再試行" })).not.toBeInTheDocument();
  });

  it("preserves manual retry after another deletion while trash refresh has failed", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    const { listPostsAction, deleteTrashPostsAction } = getPostActionsMock();
    const trash = mutablePosts.filter((post) => post.trashedAt);
    listPostsAction
      .mockResolvedValueOnce({
        ok: true,
        data: { items: trash.slice(0, 2), hasNext: true, nextCursor: "trash-002" },
      })
      .mockResolvedValueOnce({
        ok: false,
        error: { code: "INTERNAL_ERROR", message: "一覧の再取得に失敗しました" },
      });

    renderAuthedScreen();
    const anchor = await screen.findByTestId("trash-post-card-trash-002");
    await user.click(within(anchor).getByRole("button", { name: "完全に削除" }));
    await screen.findByText("一覧の再取得に失敗しました");
    const remaining = screen.getByTestId("trash-post-card-trash-001");
    await user.click(within(remaining).getByRole("button", { name: "完全に削除" }));
    await waitFor(() => expect(remaining).not.toBeInTheDocument());
    expect(screen.queryByText("投稿がありません。")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "追加取得を再試行" }));

    await screen.findByRole("checkbox", { name: "trash-003を選択" });
    expect(deleteTrashPostsAction).toHaveBeenCalledTimes(2);
    expect(listPostsAction.mock.calls[2][0].cursor).toBeUndefined();
    expect(screen.queryByRole("button", { name: "追加取得を再試行" })).not.toBeInTheDocument();
  });

  it("refreshes both loaded pages when the second page cursor is deleted", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    const { listPostsAction } = getPostActionsMock();
    const template = mutablePosts.find((post) => post.id === "trash-001")!;
    mutablePosts = Array.from({ length: 21 }, (_, index) => ({
      ...template,
      id: `trash-${index + 101}`,
      trashedAtEpochMs: Date.UTC(2026, 1, 21 - index),
    }));
    const { triggerLoadMore, restore } = mockLoadMoreObserver();
    try {
      renderAuthedScreen();
      await screen.findByTestId("trash-post-card-trash-110");
      await triggerLoadMore();
      const anchor = await screen.findByTestId("trash-post-card-trash-120");
      expect(screen.queryByTestId("trash-post-card-trash-121")).not.toBeInTheDocument();
      await user.click(within(anchor).getByRole("button", { name: "完全に削除" }));

      await screen.findByTestId("trash-post-card-trash-121");
      expect(screen.getAllByTestId(/^trash-post-card-/)).toHaveLength(20);
      expect(screen.getByTestId("trash-post-card-trash-119")).toBeInTheDocument();
      expect(screen.queryByTestId("trash-post-card-trash-120")).not.toBeInTheDocument();
      expect(listPostsAction.mock.calls.map(([input]) => input.cursor)).toEqual([
        undefined, "trash-110", undefined, "trash-110",
      ]);
    } finally {
      restore();
    }
  });

  it.each([
    { scenario: "removes stale selection", selectBoth: false },
    { scenario: "preserves remaining selection", selectBoth: true },
  ])("$scenario when retrying trash pagination after cursor deletion", async ({ selectBoth }) => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    const { listPostsAction } = getPostActionsMock();
    const trash = mutablePosts.filter((post) => post.trashedAt);
    listPostsAction
      .mockResolvedValueOnce({
        ok: true,
        data: { items: trash.slice(0, 2), hasNext: true, nextCursor: "trash-002" },
      })
      .mockResolvedValueOnce({
        ok: false,
        error: { code: "INVALID_CURSOR", message: "cursor is invalid" },
      });
    const { triggerLoadMore, restore } = mockLoadMoreObserver();
    try {
      renderAuthedScreen();
      await screen.findByRole("checkbox", { name: "trash-002を選択" });
      if (selectBoth) await user.click(screen.getByRole("checkbox", { name: "trash-001を選択" }));
      await user.click(screen.getByRole("checkbox", { name: "trash-002を選択" }));
      mutablePosts = mutablePosts.filter((post) => post.id !== "trash-002");
      await triggerLoadMore();
      const retry = await screen.findByRole("button", { name: "追加取得を再試行" });
      expect(listPostsAction.mock.calls[1][0].cursor).toBe("trash-002");
      await user.click(retry);

      await waitFor(() => expect(listPostsAction).toHaveBeenCalledTimes(3));
      expect(listPostsAction.mock.calls[2][0].cursor).toBeUndefined();
      await screen.findByRole("checkbox", { name: "trash-003を選択" });
      expect(screen.queryByRole("checkbox", { name: "trash-002を選択" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "追加取得を再試行" })).not.toBeInTheDocument();
      const bulk = screen.getByRole("button", { name: "選択した投稿を完全に削除" });
      if (selectBoth) {
        expect(screen.getByRole("checkbox", { name: "trash-001を選択" })).toBeChecked();
        expect(screen.getByText("1件選択中")).toBeInTheDocument();
        await user.click(bulk);
        await user.click(screen.getByRole("button", { name: "完全に削除する" }));
        expect(getPostActionsMock().deleteTrashPostsAction).toHaveBeenCalledWith({
          postIds: ["trash-001"],
        });
      } else {
        expect(bulk).toBeDisabled();
        expect(screen.queryByText(/件選択中$/)).not.toBeInTheDocument();
        expect(screen.getByRole("checkbox", { name: "表示中の投稿を選択" })).not.toBeChecked();
      }
    } finally {
      restore();
    }
  });

  it("deletes only previously selected IDs after loading more trash posts", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    const trash = mutablePosts.filter((post) => post.trashedAt);
    getPostActionsMock().listPostsAction.mockResolvedValueOnce({
      ok: true,
      data: { items: trash.slice(0, 2), hasNext: true, nextCursor: "trash-002" },
    });

    const { triggerLoadMore, restore } = mockLoadMoreObserver();
    try {
      renderAuthedScreen();
      await screen.findByRole("checkbox", { name: "trash-001を選択" });
      await user.click(screen.getByRole("checkbox", { name: "表示中の投稿を選択" }));
      expect(screen.getByText("2件選択中")).toBeInTheDocument();
      await triggerLoadMore();

      const extra = await screen.findByRole("checkbox", { name: "trash-003を選択" });
      expect(extra).not.toBeChecked();
      await user.click(screen.getByRole("button", { name: "選択した投稿を完全に削除" }));
      expect(screen.getByText("2件の投稿を完全に削除しますか?")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "完全に削除する" }));
      expect(getPostActionsMock().deleteTrashPostsAction).toHaveBeenCalledWith({
        postIds: ["trash-001", "trash-002"],
      });
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(getPostActionsMock().deleteTrashPostsAction).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("checkbox", { name: "trash-001を選択" })).not.toBeInTheDocument();
      expect(screen.queryByRole("checkbox", { name: "trash-002を選択" })).not.toBeInTheDocument();
      expect(screen.getByRole("checkbox", { name: "trash-003を選択" })).not.toBeChecked();
      expect(screen.getByRole("button", { name: "選択した投稿を完全に削除" })).toBeDisabled();
    } finally {
      restore();
    }
  });

  it("opens selected-delete confirmation dialog and deletes selected posts on confirm", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");

    renderAuthedScreen();

    await screen.findByRole("checkbox", { name: "trash-001を選択" });

    await user.click(screen.getByRole("checkbox", { name: "trash-001を選択" }));
    await user.click(screen.getByRole("button", { name: "選択した投稿を完全に削除" }));

    expect(screen.getByText("1件の投稿を完全に削除しますか?")).toBeInTheDocument();
    expect(screen.getByText("この操作は取り消せません。")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "完全に削除する" }));

    await waitFor(() => {
      expect(getPostActionsMock().deleteTrashPostsAction).toHaveBeenCalledWith({
        postIds: ["trash-001"],
      });
    });
    expect(toast).toHaveBeenCalledWith("投稿を完全に削除しました");
    expect(screen.queryByText("破棄候補メモ: 先週の打ち合わせメモ")).not.toBeInTheDocument();
  });

  it("keeps selected-delete dialog open on failure and allows retry", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    getPostActionsMock().deleteTrashPostsAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "削除に失敗しました",
      },
    });

    renderAuthedScreen();

    await screen.findByRole("checkbox", { name: "trash-001を選択" });
    await user.click(screen.getByRole("checkbox", { name: "trash-001を選択" }));
    await user.click(screen.getByRole("button", { name: "選択した投稿を完全に削除" }));
    await user.click(screen.getByRole("button", { name: "完全に削除する" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("削除に失敗しました");
    });
    expect(screen.getByText("1件の投稿を完全に削除しますか?")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("削除に失敗しました");
    expect(screen.getByText("この操作は取り消せません。")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "完全に削除する" }));
    await waitFor(() => {
      expect(getPostActionsMock().deleteTrashPostsAction).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByText("1件の投稿を完全に削除しますか?")).not.toBeInTheDocument();
    expect(screen.queryByText("破棄候補メモ: 先週の打ち合わせメモ")).not.toBeInTheDocument();
  });

  it("closes the delete dialog when history navigation leaves trash", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    renderAuthedScreen();
    await user.click(await screen.findByRole("checkbox", { name: "trash-001を選択" }));
    await user.click(screen.getByRole("button", { name: "選択した投稿を完全に削除" }));
    expect(screen.getByRole("alertdialog")).toBeVisible();

    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate"));
      getNavigationMock().__mockNavigation.setQuery("view=memo");
    });

    await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(getPostActionsMock().deleteTrashPostsAction).not.toHaveBeenCalled();
  });

  it.each(["row", "bulk"])("refetches trash and restores controls when %s deletion rejects", async (kind) => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");
    const { deleteTrashPostsAction, listPostsAction } = getPostActionsMock();
    deleteTrashPostsAction.mockRejectedValueOnce(new Error("network disconnected"));
    renderAuthedScreen();
    const checkbox = await screen.findByRole("checkbox", { name: "trash-001を選択" });
    const initialRequests = listPostsAction.mock.calls.length;
    await user.click(checkbox);
    if (kind === "bulk") {
      await user.click(screen.getByRole("button", { name: "選択した投稿を完全に削除" }));
      await user.click(screen.getByRole("button", { name: "完全に削除する" }));
    } else {
      const card = screen.getByTestId("trash-post-card-trash-001");
      await user.click(within(card).getByRole("button", { name: "完全に削除" }));
    }

    await waitFor(() => expect(listPostsAction.mock.calls.length).toBeGreaterThan(initialRequests));
    expect(listPostsAction).toHaveBeenLastCalledWith(expect.objectContaining({ view: "trash" }));
    expect(toast.error).toHaveBeenCalledWith("削除結果を確認できませんでした。一覧を確認してください。");
    expect(deleteTrashPostsAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    const row = await screen.findByRole("checkbox", { name: "trash-001を選択" });
    expect(row).not.toBeChecked();
    const bulk = screen.getByRole("button", { name: "選択した投稿を完全に削除" });
    expect(bulk).toBeDisabled();
    await user.click(row);
    await user.click(bulk);
    expect(screen.getByRole("button", { name: "完全に削除する" })).toBeEnabled();
  });

  it("resets trash selections when leaving and returning to trash view", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=trash");

    renderAuthedScreen();

    await screen.findByRole("checkbox", { name: "trash-001を選択" });

    await user.click(screen.getByRole("checkbox", { name: "trash-001を選択" }));
    expect(screen.getByText("1件選択中")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "メモ" }));
    await user.click(screen.getByRole("button", { name: "ごみ箱" }));

    await screen.findByRole("checkbox", { name: "trash-001を選択" });
    expect(screen.queryByText("1件選択中")).not.toBeInTheDocument();
  });

  it("opens inline memo edit and returns to normal view on cancel", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    const memoText = await screen.findByText("買い物メモ: 牛乳、パン、トマト");
    const memoCard = memoText.closest("article");

    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "編集" }));

    expect(within(memoCard).getByRole("button", { name: "更新する" })).toBeInTheDocument();

    await user.click(within(memoCard).getByRole("button", { name: "キャンセル" }));

    expect(within(memoCard).queryByRole("button", { name: "更新する" })).not.toBeInTheDocument();
  });

  it("shows discard confirmation on memo cancel when memo edit is dirty", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    const memoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "編集" }));
    const input = within(memoCard).getByLabelText("メモ本文");
    await user.clear(input);
    await user.type(input, "キャンセル確認");
    await user.click(within(memoCard).getByRole("button", { name: "キャンセル" }));

    expect(screen.getByText("変更を破棄しますか？")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "編集を続ける" }));
    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
    expect(within(memoCard).getByLabelText("メモ本文")).toHaveValue("キャンセル確認");

    await user.click(within(memoCard).getByRole("button", { name: "キャンセル" }));
    await user.click(screen.getByRole("button", { name: "変更を破棄する" }));
    expect(within(memoCard).queryByRole("button", { name: "更新する" })).not.toBeInTheDocument();
  });

  it("does not show discard confirmation after memo edit is saved and reopened", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    const originalCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!originalCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(originalCard).getByRole("button", { name: "編集" }));
    const input = within(originalCard).getByLabelText("メモ本文");
    await user.clear(input);
    await user.type(input, "保存後のメモ");
    await user.click(within(originalCard).getByRole("button", { name: "更新する" }));

    await waitFor(() => {
      expect(screen.getByText("保存後のメモ")).toBeInTheDocument();
    });

    const savedCard = screen.getByText("保存後のメモ").closest("article");
    if (!savedCard) {
      throw new Error("saved memo card not found");
    }

    await user.click(within(savedCard).getByRole("button", { name: "編集" }));
    await user.click(within(savedCard).getByRole("button", { name: "キャンセル" }));

    expect(within(savedCard).queryByRole("button", { name: "更新する" })).not.toBeInTheDocument();
    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
  });

  it("opens note edit modal and updates note", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    expect(screen.getByRole("button", { name: "ノートを書く" })).toBeInTheDocument();

    const noteCard = await findTodayLearningNoteCard();

    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "編集" }));

    expect(screen.getByRole("button", { name: "更新する" })).toBeInTheDocument();
    const titleInput = screen.getByLabelText("ノートタイトル");
    await user.clear(titleInput);
    await user.type(titleInput, "保存時ダイアログ確認");

    await user.click(screen.getByRole("button", { name: "更新する" }));

    await waitFor(() => {
      expect(getPostActionsMock().updatePostAction).toHaveBeenCalledWith(
        expect.objectContaining({
          postId: "post-002",
        })
      );
    });
    expect(toast).toHaveBeenCalledWith("更新しました");
    await waitFor(() => {
      expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
    expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenLastCalledWith("/?view=note");
  });

  it("shows discard confirmation on query change while memo edit is dirty", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    const memoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "編集" }));
    const input = within(memoCard).getByLabelText("メモ本文");
    await user.clear(input);
    await user.type(input, "変更したメモ");

    await user.click(screen.getByRole("button", { name: "ノート" }));
    expect(screen.getByText("変更を破棄しますか？")).toBeInTheDocument();
    expect(getNavigationMock().__mockNavigation.getPushMock()).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { level: 2, name: "ノート" })).not.toBeInTheDocument();
    expect(input).toHaveValue("変更したメモ");

    await user.click(screen.getByRole("button", { name: "編集を続ける" }));
    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
    expect(input).toHaveValue("変更したメモ");

    await user.click(screen.getByRole("button", { name: "ノート" }));
    await user.click(screen.getByRole("button", { name: "変更を破棄する" }));

    await waitFor(() => {
      expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenCalledWith("/?view=note");
    });
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 2, name: "ノート" })).toBeInTheDocument();
    });
  });

  it("defers switching to another post edit until discard is confirmed", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    const firstMemoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    const secondMemoCard = screen.getByText("打ち合わせは金曜 14:00 から").closest("article");
    if (!firstMemoCard || !secondMemoCard) {
      throw new Error("memo cards not found");
    }

    await user.click(within(firstMemoCard).getByRole("button", { name: "編集" }));
    const firstInput = within(firstMemoCard).getByLabelText("メモ本文");
    await user.clear(firstInput);
    await user.type(firstInput, "1件目を編集中");

    await user.click(within(secondMemoCard).getByRole("button", { name: "編集" }));
    expect(screen.getByText("変更を破棄しますか？")).toBeInTheDocument();
    expect(within(secondMemoCard).queryByRole("button", { name: "更新する" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "変更を破棄する" }));

    await waitFor(() => {
      expect(within(firstMemoCard).queryByRole("button", { name: "更新する" })).not.toBeInTheDocument();
      expect(within(secondMemoCard).getByRole("button", { name: "更新する" })).toBeInTheDocument();
    });
  });

  it("routes note close request through discard confirmation", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    await user.click(screen.getByRole("button", { name: "ノートを書く" }));
    await user.type(screen.getByLabelText("ノートタイトル"), "編集中ノート");
    await user.click(screen.getByRole("button", { name: "キャンセル" }));

    expect(screen.getByText("変更を破棄しますか？")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "編集を続ける" }));
    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
    expect(screen.getByLabelText("ノートタイトル")).toHaveValue("編集中ノート");

    await user.click(screen.getByRole("button", { name: "キャンセル" }));
    await user.click(screen.getByRole("button", { name: "変更を破棄する" }));

    await waitFor(() => {
      expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
    });
  });

  it("shows discard confirmation when favorite toggle is clicked while dirty", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    const memoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "編集" }));
    const input = within(memoCard).getByLabelText("メモ本文");
    await user.clear(input);
    await user.type(input, "お気に入り切替前の編集");

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: false }));
    expect(screen.getByText("変更を破棄しますか？")).toBeInTheDocument();
    expect(getNavigationMock().__mockNavigation.getPushMock()).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "お気に入り", pressed: false })).toBeInTheDocument();
    expect(input).toHaveValue("お気に入り切替前の編集");

    await user.click(screen.getByRole("button", { name: "編集を続ける" }));
    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
    expect(input).toHaveValue("お気に入り切替前の編集");
  });

  it("applies favorite toggle after selecting discard and continue", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");

    renderAuthedScreen();

    const memoCard = (await screen.findByText("買い物メモ: 牛乳、パン、トマト")).closest("article");
    if (!memoCard) {
      throw new Error("memo card not found");
    }

    await user.click(within(memoCard).getByRole("button", { name: "編集" }));
    const input = within(memoCard).getByLabelText("メモ本文");
    await user.clear(input);
    await user.type(input, "破棄してfavorite切替");

    await user.click(screen.getByRole("button", { name: "お気に入り", pressed: false }));
    expect(screen.getByText("変更を破棄しますか？")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "変更を破棄する" }));

    await waitFor(() => {
      expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenCalledWith(
        "/?view=memo&favoriteMemo="
      );
    });
    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
    expect(screen.getByLabelText("メモ本文")).toHaveValue("");
    expect(screen.getByRole("button", { name: "お気に入り", pressed: true })).toBeInTheDocument();
  });

  it("closes note modal immediately on cancel when note is clean", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    await user.click(screen.getByRole("button", { name: "ノートを書く" }));
    expect(screen.getByLabelText("ノートタイトル")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "キャンセル" }));

    await waitFor(() => {
      expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
  });

  it("shows discard confirmation on Escape when note is dirty", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    await user.click(screen.getByRole("button", { name: "ノートを書く" }));
    await user.type(screen.getByLabelText("ノートタイトル"), "Esc確認");

    await user.keyboard("{Escape}");

    expect(screen.getByText("変更を破棄しますか？")).toBeInTheDocument();
  });

  it("closes note modal on Escape when note is clean", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    await user.click(screen.getByRole("button", { name: "ノートを書く" }));
    expect(screen.getByLabelText("ノートタイトル")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
  });

  it("pushes noteComposer query on open and removes it on clean close", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    await user.click(screen.getByRole("button", { name: "ノートを書く" }));

    await waitFor(() => {
      expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenCalledWith(
        "/?view=note&noteComposer=create"
      );
    });

    await user.click(screen.getByRole("button", { name: "キャンセル" }));
    await waitFor(() => {
      expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenCalledWith("/?view=note");
    });
  });

  it("does not refetch note list when opening and closing note composer", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    await waitFor(() => {
      expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole("button", { name: "ノートを書く" }));
    await user.click(screen.getByRole("button", { name: "キャンセル" }));

    await waitFor(() => {
      expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
    });
    expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(1);
  });

  it("pushes noteComposer edit query when opening note edit", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    const noteCard = await findTodayLearningNoteCard();
    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "編集" }));
    await waitFor(() => {
      expect(getNavigationMock().__mockNavigation.getPushMock()).toHaveBeenCalledWith(
        "/?view=note&noteComposer=edit%3Apost-002"
      );
    });
  });

  it("shows same draft when opening same note edit multiple times", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    const noteCard = await findTodayLearningNoteCard();
    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "編集" }));
    await waitFor(() => {
      expect(screen.getByLabelText("ノート本文")).toHaveTextContent("内容");
    });

    await user.click(screen.getByRole("button", { name: "キャンセル" }));
    await waitFor(() => {
      expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
    });

    await user.click(within(noteCard).getByRole("button", { name: "編集" }));
    await waitFor(() => {
      expect(screen.getByLabelText("ノート本文")).toHaveTextContent("内容");
    });
  });

  it("keeps note draft when parent re-renders while dirty", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    const { rerender, queryClient } = renderAuthedScreen();

    const noteCard = await findTodayLearningNoteCard();
    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "編集" }));
    const titleInput = screen.getByLabelText("ノートタイトル");
    await user.clear(titleInput);
    await user.type(titleInput, "親再描画でも消えない");

    expect(titleInput).toHaveValue("親再描画でも消えない");

    rerender(
      <QueryClientProvider client={queryClient}>
        <AuthedScreen authMode="stub" />
      </QueryClientProvider>
    );

    expect(screen.getByLabelText("ノートタイトル")).toHaveValue("親再描画でも消えない");
  });

  it("closes noteComposer edit and replaces URL when target post is missing", async () => {
    getNavigationMock().__mockNavigation.setQuery("view=note&noteComposer=edit:missing-post");

    renderAuthedScreen();

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("対象が見つかりません");
    });
    expect(getNavigationMock().__mockNavigation.getReplaceMock()).toHaveBeenLastCalledWith(
      "/?view=note"
    );
    expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
  });

  it("does not reapply consumed restored note draft when reopening note composer", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note&noteComposer=create");
    window.sessionStorage.setItem(
      "mono-log:relogin-draft:v1",
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        query: "view=note&noteComposer=create",
        memoDraft: "",
        editingMemoPostId: null,
        editingMemoValue: "",
        noteDraft: {
          title: "復元タイトル",
          contentJson: createDocFromPlainText("復元本文"),
          plainText: "復元本文",
        },
      })
    );

    renderAuthedScreen({ authMode: "authjs" });

    const titleInput = await screen.findByLabelText("ノートタイトル");
    expect(titleInput).toHaveValue("復元タイトル");

    await user.click(screen.getByRole("button", { name: "キャンセル" }));
    await waitFor(() => {
      expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "ノートを書く" }));
    await waitFor(() => {
      expect(screen.getByLabelText("ノートタイトル")).toHaveValue("");
    });
  });

  it("keeps restored edit note draft after relogin consumption", async () => {
    getNavigationMock().__mockNavigation.setQuery("view=note&noteComposer=edit:post-002");
    window.sessionStorage.setItem(
      "mono-log:relogin-draft:v1",
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        query: "view=note&noteComposer=edit:post-002",
        memoDraft: "",
        editingMemoPostId: null,
        editingMemoValue: "",
        noteDraft: {
          title: "復元したノートタイトル",
          contentJson: createDocFromPlainText("復元したノート本文"),
          plainText: "復元したノート本文",
        },
      })
    );

    renderAuthedScreen({ authMode: "authjs" });

    await waitFor(() => {
      expect(screen.getByLabelText("ノートタイトル")).toHaveValue("復元したノートタイトル");
    });
    await waitFor(() => {
      expect(screen.getByLabelText("ノート本文")).toHaveTextContent("復元したノート本文");
    });

    expect(screen.getByLabelText("ノート本文")).not.toHaveTextContent("内容");
  });

  it("does not show discard confirmation when reopening note edit after save", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");

    renderAuthedScreen();

    const noteCard = await findTodayLearningNoteCard();
    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "編集" }));

    const titleInput = screen.getByLabelText("ノートタイトル");
    await user.clear(titleInput);
    await user.type(titleInput, "保存後に再編集");
    await user.click(screen.getByRole("button", { name: "更新する" }));

    await waitFor(() => {
      expect(getPostActionsMock().updatePostAction).toHaveBeenCalledWith(
        expect.objectContaining({
          postId: "post-002",
          title: "保存後に再編集",
        })
      );
    });
    await waitFor(() => {
      expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
    });

    const savedCard = screen.getByText("保存後に再編集").closest("article");
    if (!savedCard) {
      throw new Error("saved note card not found");
    }

    await user.click(within(savedCard).getByRole("button", { name: "編集" }));

    expect(screen.queryByText("変更を破棄しますか？")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText("ノートタイトル")).toHaveValue("保存後に再編集");
    });
  });

  it("opens login dialog and keeps memo draft on UNAUTHORIZED", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo&stubAuth=1");
    getPostActionsMock().createPostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "UNAUTHORIZED",
        message: "ログインが必要です",
      },
    });

    renderAuthedScreen();

    const input = await screen.findByLabelText("メモ本文");
    await user.type(input, "401でも保持されるメモ");
    await user.click(screen.getByRole("button", { name: "保存する" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("ログインが必要です");
    });
    expect(input).toHaveValue("401でも保持されるメモ");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
  });

  it("keeps note input and opens login dialog on UNAUTHORIZED", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note&stubAuth=1");
    getPostActionsMock().updatePostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "UNAUTHORIZED",
        message: "ログインが必要です",
      },
    });

    renderAuthedScreen();

    const noteCard = await findTodayLearningNoteCard();
    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "編集" }));
    const titleInput = screen.getByLabelText("ノートタイトル");
    await user.clear(titleInput);
    await user.type(titleInput, "401でも保持されるノートタイトル");
    await user.click(screen.getByRole("button", { name: "更新する" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("ログインが必要です");
    });
    expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
    expect(screen.getByLabelText("ノートタイトル")).toHaveValue("401でも保持されるノートタイトル");
    expect(screen.getByLabelText("ノート本文")).toHaveTextContent("内容");
  });

  it("keeps note draft in authjs mode when create returns UNAUTHORIZED", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note");
    getPostActionsMock().createPostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "UNAUTHORIZED",
        message: "ログインが必要です",
      },
    });

    renderAuthedScreen({ authMode: "authjs" });

    await user.click(screen.getByLabelText("ノートを書く"));

    const titleInput = await screen.findByLabelText("ノートタイトル");
    const noteBody = screen.getByLabelText("ノート本文");
    await user.type(titleInput, "authjs401タイトル保持");
    await user.click(noteBody);
    await user.paste("authjs401-body-retained");
    await user.click(screen.getByRole("button", { name: "保存する" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("ログインが必要です");
    });
    expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
    expect(screen.getByLabelText("ノートタイトル")).toHaveValue("authjs401タイトル保持");
    expect(screen.getByLabelText("ノート本文")).toHaveTextContent("authjs401-body-retained");
  });

  it("opens login dialog even when relogin draft persistence fails on UNAUTHORIZED", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo");
    getPostActionsMock().createPostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "UNAUTHORIZED",
        message: "ログインが必要です",
      },
    });
    const originalSetItem = Storage.prototype.setItem;
    const setItemSpy = jest.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      key: string,
      value: string
    ) {
      if (key === "mono-log:relogin-draft:v1") {
        throw new Error("sessionStorage unavailable");
      }

      return originalSetItem.call(window.sessionStorage, key, value);
    });

    renderAuthedScreen({ authMode: "authjs" });

    const input = await screen.findByLabelText("メモ本文");
    await user.type(input, "401でも保持されるメモ");
    await user.click(screen.getByRole("button", { name: "保存する" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("ログインが必要です");
    });
    expect(setItemSpy).toHaveBeenCalled();
    expect(input).toHaveValue("401でも保持されるメモ");
    expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
  });

  it("allows continuing memo save after login flow", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=memo&stubAuth=1");
    getPostActionsMock().createPostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "UNAUTHORIZED",
        message: "ログインが必要です",
      },
    });

    renderAuthedScreen();

    const input = await screen.findByLabelText("メモ本文");
    await user.type(input, "ログイン後に保存するメモ");
    await user.click(screen.getByRole("button", { name: "保存する" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("ログインが必要です");
    });
    expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
    expect(input).toHaveValue("ログイン後に保存するメモ");

    await user.click(screen.getByRole("button", { name: "Googleでログイン" }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "ログイン" })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "保存する" }));
    await waitFor(() => {
      expect(getPostActionsMock().createPostAction).toHaveBeenCalledTimes(2);
    });
    expect(toast).toHaveBeenCalledWith("保存しました");
    expect(screen.getByText("ログイン後に保存するメモ")).toBeInTheDocument();
  });

  it("allows continuing note update after login flow", async () => {
    const user = userEvent.setup();
    getNavigationMock().__mockNavigation.setQuery("view=note&stubAuth=1");
    getPostActionsMock().updatePostAction.mockResolvedValueOnce({
      ok: false,
      error: {
        code: "UNAUTHORIZED",
        message: "ログインが必要です",
      },
    });

    renderAuthedScreen();

    const noteCard = await findTodayLearningNoteCard();
    if (!noteCard) {
      throw new Error("note card not found");
    }

    await user.click(within(noteCard).getByRole("button", { name: "編集" }));
    const titleInput = screen.getByLabelText("ノートタイトル");
    await user.clear(titleInput);
    await user.type(titleInput, "ログイン後に更新するノート");
    await user.click(screen.getByRole("button", { name: "更新する" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("ログインが必要です");
    });
    expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
    expect(screen.getByLabelText("ノートタイトル")).toHaveValue("ログイン後に更新するノート");

    await user.click(screen.getByRole("button", { name: "Googleでログイン" }));
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "ログイン" })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "更新する" }));
    await waitFor(() => {
      expect(getPostActionsMock().updatePostAction).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(toast).toHaveBeenCalledWith("更新しました");
    });
    expect(screen.queryByLabelText("ノートタイトル")).not.toBeInTheDocument();
  });

  it.each(["完全に削除", "復元"])(
    "refetches trash from the start and preserves other selections after %s on the last loaded row",
    async (action) => {
      const user = userEvent.setup();
      getNavigationMock().__mockNavigation.setQuery("view=trash");
      const { listPostsAction } = getPostActionsMock();
      const trash = mutablePosts.filter((post) => post.trashedAt);
      listPostsAction.mockResolvedValueOnce({
        ok: true,
        data: { items: trash.slice(0, 2), hasNext: true, nextCursor: "trash-002" },
      });

      renderAuthedScreen();
      const lastRow = await screen.findByTestId("trash-post-card-trash-002");
      await user.click(screen.getByRole("checkbox", { name: "表示中の投稿を選択" }));
      expect(screen.getByText("2件選択中")).toBeInTheDocument();
      await user.click(within(lastRow).getByRole("button", { name: action }));

      expect(await screen.findByRole("checkbox", { name: "trash-003を選択" })).not.toBeChecked();
      expect(listPostsAction).toHaveBeenCalledTimes(2);
      expect(listPostsAction.mock.calls[1][0].cursor).toBeUndefined();
      expect(screen.queryByRole("checkbox", { name: "trash-002を選択" })).not.toBeInTheDocument();
      expect(screen.getByRole("checkbox", { name: "trash-001を選択" })).toBeChecked();
      expect(screen.getByText("1件選択中")).toBeInTheDocument();
    }
  );

  describe("pagination after updating active lists", () => {
    // post-201 から順に古くなる12件。1ページ目の末尾は post-210。
    function seedPosts(mode: "memo" | "note", favorite = false) {
      mutablePosts = [
        ...Array.from({ length: 12 }, (_, index) => ({
          id: `post-${201 + index}`,
          mode,
          content: createDocFromPlainText(`投稿${index + 1}`),
          contentText: `投稿${index + 1}`,
          createdAt: `2026-02-16 10:${30 - index}`,
          favorite,
        })),
        ...mutablePosts.filter((post) => post.trashedAt),
      ];
    }

    function idsFrom(first: number, last: number) {
      return Array.from({ length: last - first + 1 }, (_, index) => `post-${first + index}`);
    }

    function getCard(id: string) {
      return within(screen.getByTestId(`post-card-${id}`));
    }

    let observer: ReturnType<typeof mockLoadMoreObserver>;

    beforeEach(() => {
      observer = mockLoadMoreObserver();
    });

    afterEach(() => {
      observer.restore();
    });

    it("keeps the previous last post after adding a memo and loading the next page", async () => {
      const user = userEvent.setup();
      seedPosts("memo");
      const { container } = renderAuthedScreen();
      await screen.findByTestId("post-card-post-210");

      await user.type(screen.getByLabelText("メモ本文"), "追加したメモ");
      await user.click(screen.getByRole("button", { name: "保存する" }));
      await screen.findByTestId("post-card-post-213");
      await observer.triggerLoadMore();
      await screen.findByTestId("post-card-post-212");

      expect(getRenderedPostIds(container)).toEqual(["post-213", ...idsFrom(201, 212)]);
    });

    it("shows a saved memo sorted below others after the loaded list has shrunk", async () => {
      const user = userEvent.setup();
      seedPosts("memo");
      const { container } = renderAuthedScreen();
      await screen.findByTestId("post-card-post-210");
      for (const id of idsFrom(206, 209)) {
        await user.click(getCard(id).getByRole("button", { name: "削除" }));
        await waitFor(() => expect(screen.queryByTestId(`post-card-${id}`)).not.toBeInTheDocument());
      }

      // 同じ分に作られた投稿があると、保存した投稿が先頭以外に並ぶことがある。
      const saved: PostRecord = {
        id: "post-200",
        mode: "memo",
        content: createDocFromPlainText("同じ分のメモ"),
        contentText: "同じ分のメモ",
        createdAt: "2026-02-16 10:22",
        favorite: false,
      };
      getPostActionsMock().createPostAction.mockResolvedValueOnce({ ok: true, data: saved });
      await user.type(screen.getByLabelText("メモ本文"), "同じ分のメモ");
      await user.click(screen.getByRole("button", { name: "保存する" }));

      await waitFor(() => expect(screen.getByLabelText("メモ本文")).toHaveValue(""));
      await screen.findByTestId("post-card-post-200");
      expect(getRenderedPostIds(container)).toEqual([...idsFrom(201, 205), "post-200", "post-210"]);
    });

    it.each(["memo", "note"] as const)(
      "reloads the %s list from the start after trashing the last loaded post",
      async (mode) => {
        const user = userEvent.setup();
        seedPosts(mode);
        getNavigationMock().__mockNavigation.setQuery(`view=${mode}`);
        const { container } = renderAuthedScreen();
        await screen.findByTestId("post-card-post-210");

        await user.click(getCard("post-210").getByRole("button", { name: "削除" }));
        await screen.findByTestId("post-card-post-211");
        await observer.triggerLoadMore();
        await screen.findByTestId("post-card-post-212");

        expect(getRenderedPostIds(container)).toEqual([...idsFrom(201, 209), "post-211", "post-212"]);
        expect(getPostActionsMock().listPostsAction.mock.calls.map(([input]) => input.cursor)).toEqual([
          undefined, undefined, "post-211",
        ]);
      }
    );

    it.each(["memo", "note"] as const)(
      "reloads the favorite %s list from the start after unfavoriting the last loaded post",
      async (mode) => {
        const user = userEvent.setup();
        seedPosts(mode, true);
        getNavigationMock().__mockNavigation.setQuery(
          `view=${mode}&${mode === "memo" ? "favoriteMemo" : "favoriteNote"}`
        );
        const { container } = renderAuthedScreen();
        await screen.findByTestId("post-card-post-210");

        await user.click(getCard("post-210").getByRole("button", { name: "お気に入り" }));
        await screen.findByTestId("post-card-post-211");
        await observer.triggerLoadMore();
        await screen.findByTestId("post-card-post-212");

        expect(getRenderedPostIds(container)).toEqual([...idsFrom(201, 209), "post-211", "post-212"]);
      }
    );

    it("keeps every memo after restoring one from trash and loading the next page", async () => {
      const user = userEvent.setup();
      seedPosts("memo");
      const restored = mutablePosts.find((post) => post.id === "trash-001")!;
      restored.createdAt = "2026-02-16 11:00";
      const { container } = renderAuthedScreen();
      await screen.findByTestId("post-card-post-210");

      await user.click(screen.getByRole("button", { name: "ごみ箱" }));
      const trashCard = await screen.findByTestId("trash-post-card-trash-001");
      await user.click(within(trashCard).getByRole("button", { name: "復元" }));
      await waitFor(() => expect(trashCard).not.toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: "メモ" }));
      await screen.findByTestId("post-card-trash-001");
      await observer.triggerLoadMore();
      await screen.findByTestId("post-card-post-212");

      expect(getRenderedPostIds(container)).toEqual(["trash-001", ...idsFrom(201, 212)]);
    });

    it("keeps the loaded memos and offers retry when reloading after trashing fails", async () => {
      const user = userEvent.setup();
      seedPosts("memo");
      const { container } = renderAuthedScreen();
      await screen.findByTestId("post-card-post-210");
      const { listPostsAction } = getPostActionsMock();
      listPostsAction.mockResolvedValueOnce({
        ok: false,
        error: { code: "INTERNAL_ERROR", message: "一覧の再取得に失敗しました" },
      });

      await user.click(getCard("post-210").getByRole("button", { name: "削除" }));
      await screen.findByText("一覧の再取得に失敗しました");
      expect(getRenderedPostIds(container)).toEqual(idsFrom(201, 209));
      await user.click(screen.getByRole("button", { name: "追加取得を再試行" }));

      await screen.findByTestId("post-card-post-211");
      expect(listPostsAction.mock.calls[2][0].cursor).toBeUndefined();
      expect(screen.queryByRole("button", { name: "追加取得を再試行" })).not.toBeInTheDocument();
    });

    // 次の一覧取得を、呼び出し時点の内容のまま保留する。
    function holdNextListResponse() {
      const { listPostsAction } = getPostActionsMock();
      const respond = listPostsAction.getMockImplementation()!;
      let release = () => {};
      listPostsAction.mockImplementationOnce(async (input: ListPostsInput) => {
        const response = await respond(input);
        const staleResponse = { ...response, data: { ...response.data, items: clonePosts(response.data.items) } };
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return staleResponse;
      });
      return async () => {
        await act(async () => {
          release();
          // 応答の反映と再描画を待つ。
          await new Promise((resolve) => setTimeout(resolve, 20));
        });
      };
    }

    it("keeps both memos hidden when another is trashed during the reload", async () => {
      const user = userEvent.setup();
      seedPosts("memo");
      const { container } = renderAuthedScreen();
      await screen.findByTestId("post-card-post-210");
      const releaseStaleResponse = holdNextListResponse();

      await user.click(getCard("post-210").getByRole("button", { name: "削除" }));
      await waitFor(() => expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2));
      await user.click(getCard("post-201").getByRole("button", { name: "削除" }));
      await waitFor(() => expect(screen.queryByTestId("post-card-post-201")).not.toBeInTheDocument());
      await releaseStaleResponse();

      expect(screen.queryByTestId("post-card-post-201")).not.toBeInTheDocument();
      await screen.findByTestId("post-card-post-212");
      expect(getRenderedPostIds(container)).toEqual([...idsFrom(202, 209), "post-211", "post-212"]);
    });

    it("keeps a memo saved during the reload", async () => {
      const user = userEvent.setup();
      seedPosts("memo");
      const { container } = renderAuthedScreen();
      await screen.findByTestId("post-card-post-210");
      const releaseStaleResponse = holdNextListResponse();

      await user.click(getCard("post-210").getByRole("button", { name: "削除" }));
      await waitFor(() => expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2));
      await user.type(screen.getByLabelText("メモ本文"), "再取得中のメモ");
      await user.click(screen.getByRole("button", { name: "保存する" }));
      await screen.findByTestId("post-card-post-213");
      await releaseStaleResponse();

      expect(screen.getByTestId("post-card-post-213")).toBeInTheDocument();
      await observer.triggerLoadMore();
      await screen.findByTestId("post-card-post-212");
      expect(getRenderedPostIds(container)).toEqual([
        "post-213", ...idsFrom(201, 209), "post-211", "post-212",
      ]);
    });

    it("keeps both memos hidden when another is unfavorited during the favorite list reload", async () => {
      const user = userEvent.setup();
      seedPosts("memo", true);
      getNavigationMock().__mockNavigation.setQuery("view=memo&favoriteMemo");
      const { container } = renderAuthedScreen();
      await screen.findByTestId("post-card-post-210");
      const releaseStaleResponse = holdNextListResponse();

      await user.click(getCard("post-210").getByRole("button", { name: "お気に入り" }));
      await waitFor(() => expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2));
      await user.click(getCard("post-201").getByRole("button", { name: "お気に入り" }));
      await waitFor(() => expect(screen.queryByTestId("post-card-post-201")).not.toBeInTheDocument());
      await releaseStaleResponse();

      expect(screen.queryByTestId("post-card-post-201")).not.toBeInTheDocument();
      await screen.findByTestId("post-card-post-212");
      expect(getRenderedPostIds(container)).toEqual([...idsFrom(202, 209), "post-211", "post-212"]);
    });

    it("keeps both trash posts hidden when another is deleted during the reload", async () => {
      const user = userEvent.setup();
      getNavigationMock().__mockNavigation.setQuery("view=trash");
      const trash = mutablePosts.filter((post) => post.trashedAt);
      getPostActionsMock().listPostsAction.mockResolvedValueOnce({
        ok: true,
        data: { items: trash.slice(0, 2), hasNext: true, nextCursor: "trash-002" },
      });
      renderAuthedScreen();
      const last = await screen.findByTestId("trash-post-card-trash-002");
      const releaseStaleResponse = holdNextListResponse();

      await user.click(within(last).getByRole("button", { name: "完全に削除" }));
      await waitFor(() => expect(getPostActionsMock().listPostsAction).toHaveBeenCalledTimes(2));
      const first = screen.getByTestId("trash-post-card-trash-001");
      await user.click(within(first).getByRole("button", { name: "完全に削除" }));
      await waitFor(() => expect(first).not.toBeInTheDocument());
      await releaseStaleResponse();

      expect(screen.queryByTestId("trash-post-card-trash-001")).not.toBeInTheDocument();
      await screen.findByTestId("trash-post-card-trash-003");
      expect(screen.getAllByTestId(/^trash-post-card-/)).toHaveLength(1);
    });

    describe("while the next page is loading", () => {
      // 2ページ目の応答を、読み込み開始時点の内容のまま保留する。
      async function startLoadingNextPage() {
        const { listPostsAction } = getPostActionsMock();
        const callCount = listPostsAction.mock.calls.length;
        const release = holdNextListResponse();
        await observer.triggerLoadMore();
        await waitFor(() => expect(listPostsAction).toHaveBeenCalledTimes(callCount + 1));
        return release;
      }

      function getRequestedCursors() {
        return getPostActionsMock().listPostsAction.mock.calls.map(([input]) => input.cursor);
      }

      it.each(["memo", "note"] as const)("keeps a trashed %s hidden and loads the rest", async (mode) => {
        const user = userEvent.setup();
        seedPosts(mode);
        getNavigationMock().__mockNavigation.setQuery(`view=${mode}`);
        const { container } = renderAuthedScreen();
        await screen.findByTestId("post-card-post-210");
        const releaseStaleResponse = await startLoadingNextPage();

        await user.click(getCard("post-201").getByRole("button", { name: "削除" }));
        await waitFor(() => expect(screen.queryByTestId("post-card-post-201")).not.toBeInTheDocument());
        await releaseStaleResponse();

        // スクロールし直さなくても続きが表示される。
        await screen.findByTestId("post-card-post-212");
        expect(getRenderedPostIds(container)).toEqual(idsFrom(202, 212));
        expect(getRequestedCursors()).toEqual([undefined, "post-210", "post-210"]);
      });

      it("reloads from the start when the last loaded memo is trashed", async () => {
        const user = userEvent.setup();
        seedPosts("memo");
        const { container } = renderAuthedScreen();
        await screen.findByTestId("post-card-post-210");
        const releaseStaleResponse = await startLoadingNextPage();

        await user.click(getCard("post-210").getByRole("button", { name: "削除" }));
        await screen.findByTestId("post-card-post-211");
        await releaseStaleResponse();
        await observer.triggerLoadMore();
        await screen.findByTestId("post-card-post-212");

        expect(getRenderedPostIds(container)).toEqual([...idsFrom(201, 209), "post-211", "post-212"]);
        expect(getRequestedCursors()).toEqual([undefined, "post-210", undefined, "post-211"]);
      });

      it("keeps an unfavorited memo hidden in the favorite list", async () => {
        const user = userEvent.setup();
        seedPosts("memo", true);
        getNavigationMock().__mockNavigation.setQuery("view=memo&favoriteMemo");
        const { container } = renderAuthedScreen();
        await screen.findByTestId("post-card-post-210");
        const releaseStaleResponse = await startLoadingNextPage();

        await user.click(getCard("post-201").getByRole("button", { name: "お気に入り" }));
        await waitFor(() => expect(screen.queryByTestId("post-card-post-201")).not.toBeInTheDocument());
        await releaseStaleResponse();

        await screen.findByTestId("post-card-post-212");
        expect(getRenderedPostIds(container)).toEqual(idsFrom(202, 212));
      });

      it("keeps a saved memo", async () => {
        const user = userEvent.setup();
        seedPosts("memo");
        const { container } = renderAuthedScreen();
        await screen.findByTestId("post-card-post-210");
        const releaseStaleResponse = await startLoadingNextPage();

        await user.type(screen.getByLabelText("メモ本文"), "読み込み中のメモ");
        await user.click(screen.getByRole("button", { name: "保存する" }));
        await screen.findByTestId("post-card-post-213");
        await releaseStaleResponse();

        await screen.findByTestId("post-card-post-212");
        expect(getRenderedPostIds(container)).toEqual(["post-213", ...idsFrom(201, 212)]);
      });

      it("keeps an edited memo", async () => {
        const user = userEvent.setup();
        seedPosts("memo");
        const { container } = renderAuthedScreen();
        await screen.findByTestId("post-card-post-210");
        const releaseStaleResponse = await startLoadingNextPage();
        // 既定のモックは取得済みの投稿も書き換えるため、別のオブジェクトを返す。
        getPostActionsMock().updatePostAction.mockResolvedValueOnce({
          ok: true,
          data: {
            ...mutablePosts[0],
            content: createDocFromPlainText("編集後のメモ"),
            contentText: "編集後のメモ",
          },
        });

        await user.click(getCard("post-201").getByRole("button", { name: "編集" }));
        const input = screen.getByDisplayValue("投稿1");
        await user.clear(input);
        await user.type(input, "編集後のメモ");
        await user.click(screen.getByRole("button", { name: "更新する" }));
        await screen.findByText("編集後のメモ");
        await releaseStaleResponse();

        await screen.findByTestId("post-card-post-212");
        expect(getCard("post-201").getByText("編集後のメモ")).toBeInTheDocument();
        expect(getRenderedPostIds(container)).toEqual(idsFrom(201, 212));
      });

      it.each(["完全に削除", "復元"])("keeps a trash post hidden after %s", async (name) => {
        const user = userEvent.setup();
        getNavigationMock().__mockNavigation.setQuery("view=trash");
        const trash = mutablePosts.filter((post) => post.trashedAt);
        getPostActionsMock().listPostsAction.mockResolvedValueOnce({
          ok: true,
          data: { items: trash.slice(0, 2), hasNext: true, nextCursor: "trash-002" },
        });
        renderAuthedScreen();
        const first = await screen.findByTestId("trash-post-card-trash-001");
        const releaseStaleResponse = await startLoadingNextPage();

        await user.click(within(first).getByRole("button", { name }));
        await waitFor(() => expect(first).not.toBeInTheDocument());
        await releaseStaleResponse();

        await screen.findByTestId("trash-post-card-trash-003");
        const ids = screen.getAllByTestId(/^trash-post-card-/).map((card) => card.dataset.testid);
        expect(ids).toEqual(["trash-post-card-trash-002", "trash-post-card-trash-003"]);
      });

      it("does not show a not-yet-loaded memo trashed from the favorite list", async () => {
        const user = userEvent.setup();
        seedPosts("memo");
        mutablePosts.find((post) => post.id === "post-211")!.favorite = true;
        const { container } = renderAuthedScreen();
        await screen.findByTestId("post-card-post-210");
        const releaseStaleResponse = await startLoadingNextPage();

        await user.click(screen.getByTestId("favorite-filter-toggle"));
        await waitFor(() => expect(getRenderedPostIds(container)).toEqual(["post-211"]));
        await user.click(getCard("post-211").getByRole("button", { name: "削除" }));
        await waitFor(() => expect(screen.queryByTestId("post-card-post-211")).not.toBeInTheDocument());
        await user.click(screen.getByTestId("favorite-filter-toggle"));
        await screen.findByTestId("post-card-post-210");
        await releaseStaleResponse();

        await screen.findByTestId("post-card-post-212");
        expect(getRenderedPostIds(container)).toEqual([...idsFrom(201, 210), "post-212"]);
      });

      it("keeps the change and offers retry when loading the rest fails", async () => {
        const user = userEvent.setup();
        seedPosts("memo");
        const { container } = renderAuthedScreen();
        await screen.findByTestId("post-card-post-210");
        const releaseStaleResponse = await startLoadingNextPage();
        getPostActionsMock().listPostsAction.mockResolvedValueOnce({
          ok: false,
          error: { code: "INTERNAL_ERROR", message: "続きの取得に失敗しました" },
        });

        await user.click(getCard("post-201").getByRole("button", { name: "削除" }));
        const retry = await screen.findByRole("button", { name: "追加取得を再試行" });
        await releaseStaleResponse();
        expect(getRenderedPostIds(container)).toEqual(idsFrom(202, 210));
        await user.click(retry);
        await screen.findByTestId("post-card-post-212");

        expect(getRenderedPostIds(container)).toEqual(idsFrom(202, 212));
      });
    });
  });
});
