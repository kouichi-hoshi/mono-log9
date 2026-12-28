import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TrashDeleteDialog from "@/components/authed/TrashDeleteDialog";

describe("TrashDeleteDialog", () => {
  it("renders selected-delete title with selected count", () => {
    render(
      <TrashDeleteDialog
        open
        selectedCount={3}
        submitting={false}
        errorMessage={null}
        onOpenChange={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.getByText("3件の投稿を完全に削除しますか?")).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription("この操作は取り消せません。");
    expect(screen.getByRole("button", { name: "キャンセル" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "完全に削除する" })).toHaveClass("bg-red-700", "text-white");
  });

  it("renders error message when provided", () => {
    render(
      <TrashDeleteDialog
        open
        selectedCount={1}
        submitting={false}
        errorMessage="削除に失敗しました"
        onOpenChange={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("削除に失敗しました");
    expect(screen.getByText("この操作は取り消せません。")).toBeVisible();
  });

  it("calls onConfirm when delete button is clicked", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();

    render(
      <TrashDeleteDialog
        open
        selectedCount={1}
        submitting={false}
        errorMessage={null}
        onOpenChange={jest.fn()}
        onConfirm={onConfirm}
      />
    );

    await user.click(screen.getByRole("button", { name: "完全に削除する" }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("calls onOpenChange(false) when cancel is clicked", async () => {
    const user = userEvent.setup();
    const onOpenChange = jest.fn();

    render(
      <TrashDeleteDialog
        open
        selectedCount={1}
        submitting={false}
        errorMessage={null}
        onOpenChange={onOpenChange}
        onConfirm={jest.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: "キャンセル" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("disables buttons and shows loading label while submitting", async () => {
    const user = userEvent.setup();
    const onOpenChange = jest.fn();
    const onConfirm = jest.fn();

    render(
      <TrashDeleteDialog
        open
        selectedCount={1}
        submitting
        errorMessage={null}
        onOpenChange={onOpenChange}
        onConfirm={onConfirm}
      />
    );

    const cancelButton = screen.getByRole("button", { name: "キャンセル" });
    const submitButton = screen.getByRole("button", { name: "削除中..." });
    expect(cancelButton).toBeDisabled();
    expect(submitButton).toBeDisabled();

    await user.click(cancelButton);
    await user.click(submitButton);

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("does not render when closed", () => {
    render(
      <TrashDeleteDialog
        open={false}
        selectedCount={0}
        submitting={false}
        errorMessage={null}
        onOpenChange={jest.fn()}
        onConfirm={jest.fn()}
      />
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
