"use client";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

type TrashBulkActionsProps = {
  hasSelection: boolean;
  selectedCount: number;
  hasTrashPosts: boolean;
  onToggleSelectAll: () => void;
  onDeleteSelected: () => void;
};

export default function TrashBulkActions({
  hasSelection,
  selectedCount,
  hasTrashPosts,
  onToggleSelectAll,
  onDeleteSelected,
}: TrashBulkActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-foreground/10 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm transition-colors hover:text-foreground/90">
          <Checkbox
            checked={hasSelection}
            disabled={!hasTrashPosts}
            aria-label={hasSelection ? "選択を解除" : "表示中の投稿を選択"}
            onCheckedChange={onToggleSelectAll}
          />
          <span>{hasSelection ? "選択を解除" : "表示中の投稿を選択"}</span>
        </label>

        {hasSelection && <p className="text-sm text-foreground/80">{selectedCount}件選択中</p>}
      </div>
      <Button
        type="button"
        variant="destructive-outline"
        size="sm"
        className="ml-auto w-44 max-w-full"
        disabled={!hasSelection || !hasTrashPosts}
        onClick={onDeleteSelected}
      >
        選択した投稿を完全に削除
      </Button>
    </div>
  );
}
