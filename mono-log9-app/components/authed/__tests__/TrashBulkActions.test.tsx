import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TrashBulkActions from "@/components/authed/TrashBulkActions";

describe("TrashBulkActions", () => {
  it("shows select-visible label when no rows are selected", async () => {
    const user = userEvent.setup();
    const onToggleSelectAll = jest.fn();

    render(
      <TrashBulkActions
        hasSelection={false}
        selectedCount={0}
        hasTrashPosts
        onToggleSelectAll={onToggleSelectAll}
        onDeleteSelected={jest.fn()}
      />
    );

    expect(screen.getByText("表示中の投稿を選択")).toBeInTheDocument();
    expect(screen.queryByText("0件選択中")).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "表示中の投稿を選択" }));

    expect(onToggleSelectAll).toHaveBeenCalledTimes(1);
  });

  it("shows clear label and selected count when rows are selected", () => {
    render(
      <TrashBulkActions
        hasSelection
        selectedCount={2}
        hasTrashPosts
        onToggleSelectAll={jest.fn()}
        onDeleteSelected={jest.fn()}
      />
    );

    expect(screen.getByText("選択を解除")).toBeInTheDocument();
    expect(screen.getByText("2件選択中")).toBeInTheDocument();
  });

  it.each([0, 1, 2])("allows deletion only for a nonempty selection (%i selected)", async (selectedCount) => {
    const user = userEvent.setup();
    const onDeleteSelected = jest.fn();
    render(
      <TrashBulkActions
        hasSelection={selectedCount > 0}
        selectedCount={selectedCount}
        hasTrashPosts
        onToggleSelectAll={jest.fn()}
        onDeleteSelected={onDeleteSelected}
      />
    );

    const button = screen.getByRole("button");
    expect(button).toHaveAccessibleName("選択した投稿を完全に削除");
    expect(button).toHaveClass("border", "border-red-700", "text-red-700", "bg-background");
    if (selectedCount === 0) expect(button).toBeDisabled();
    else expect(button).toBeEnabled();
    await user.click(button);
    expect(onDeleteSelected).toHaveBeenCalledTimes(selectedCount > 0 ? 1 : 0);
  });

  it("disables selection and deletion when no trash posts are present", () => {
    render(
      <TrashBulkActions
        hasSelection={false}
        selectedCount={0}
        hasTrashPosts={false}
        onToggleSelectAll={jest.fn()}
        onDeleteSelected={jest.fn()}
      />
    );

    expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(screen.getByRole("button")).toHaveAccessibleName("選択した投稿を完全に削除");
    expect(screen.getByRole("button")).toBeDisabled();
  });
});
