import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import DiscardConfirmDialog from "@/components/authed/DiscardConfirmDialog";

describe("DiscardConfirmDialog", () => {
  it("renders discard confirmation texts when open", () => {
    render(<DiscardConfirmDialog open onOpenChange={jest.fn()} onConfirm={jest.fn()} />);

    expect(screen.getByRole("alertdialog", { name: "変更を破棄しますか？" })).toHaveAccessibleDescription(
      "保存していない変更は失われます。"
    );
    expect(screen.getByRole("button", { name: "編集を続ける" })).toHaveClass("bg-foreground", "text-background");
    expect(screen.getByRole("button", { name: "変更を破棄する" })).toHaveClass("border-red-700", "text-red-700");
  });

  it("does not render when closed", () => {
    render(<DiscardConfirmDialog open={false} onOpenChange={jest.fn()} onConfirm={jest.fn()} />);

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("calls onOpenChange(false) when cancel is clicked", async () => {
    const user = userEvent.setup();
    const onOpenChange = jest.fn();

    render(<DiscardConfirmDialog open onOpenChange={onOpenChange} onConfirm={jest.fn()} />);

    await user.click(screen.getByRole("button", { name: "編集を続ける" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("calls onConfirm when confirm is clicked", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();

    render(<DiscardConfirmDialog open onOpenChange={jest.fn()} onConfirm={onConfirm} />);

    await user.click(screen.getByRole("button", { name: "変更を破棄する" }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
