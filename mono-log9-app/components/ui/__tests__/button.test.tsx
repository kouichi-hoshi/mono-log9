import { render, screen } from "@testing-library/react";

import { Button } from "@/components/ui/button";

describe("destructive button variants", () => {
  it("uses a filled red button for permanent deletion", () => {
    render(<Button variant="destructive">完全に削除する</Button>);

    expect(screen.getByRole("button")).toHaveClass("bg-red-700", "text-white");
  });

  it("uses red text and an outline for discarding changes", () => {
    render(<Button variant="destructive-outline">変更を破棄する</Button>);

    expect(screen.getByRole("button")).toHaveClass(
      "border", "bg-background", "border-red-700", "text-red-700"
    );
  });
});
