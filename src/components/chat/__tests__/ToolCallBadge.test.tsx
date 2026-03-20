import { describe, test, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ToolCallBadge, getToolCallLabel } from "../ToolCallBadge";

describe("getToolCallLabel", () => {
  test("str_replace_editor create", () => {
    expect(getToolCallLabel("str_replace_editor", { command: "create", path: "/components/Card.jsx" })).toBe("Creating Card.jsx");
  });

  test("str_replace_editor str_replace", () => {
    expect(getToolCallLabel("str_replace_editor", { command: "str_replace", path: "/components/Button.tsx" })).toBe("Editing Button.tsx");
  });

  test("str_replace_editor insert", () => {
    expect(getToolCallLabel("str_replace_editor", { command: "insert", path: "/lib/utils.ts" })).toBe("Editing utils.ts");
  });

  test("str_replace_editor view", () => {
    expect(getToolCallLabel("str_replace_editor", { command: "view", path: "/lib/index.ts" })).toBe("Reading index.ts");
  });

  test("str_replace_editor undo_edit", () => {
    expect(getToolCallLabel("str_replace_editor", { command: "undo_edit", path: "/components/App.tsx" })).toBe("Undoing edit to App.tsx");
  });

  test("file_manager delete", () => {
    expect(getToolCallLabel("file_manager", { command: "delete", path: "/components/old.jsx" })).toBe("Deleting old.jsx");
  });

  test("file_manager rename", () => {
    expect(getToolCallLabel("file_manager", { command: "rename", path: "/components/foo.jsx", new_path: "/components/bar.jsx" })).toBe("Renaming foo.jsx");
  });

  test("unknown tool falls back to toolName", () => {
    expect(getToolCallLabel("some_other_tool", {})).toBe("some_other_tool");
  });
});

describe("ToolCallBadge", () => {
  test("shows human-readable label instead of raw tool name", () => {
    render(
      <ToolCallBadge
        toolInvocation={{
          toolName: "str_replace_editor",
          args: { command: "create", path: "/components/Card.jsx" },
          state: "result",
          result: "Success",
        }}
      />
    );
    expect(screen.getByText("Creating Card.jsx")).toBeDefined();
    expect(screen.queryByText("str_replace_editor")).toBeNull();
  });

  test("shows spinner when state is call", () => {
    const { container } = render(
      <ToolCallBadge
        toolInvocation={{
          toolName: "str_replace_editor",
          args: { command: "str_replace", path: "/components/Button.tsx" },
          state: "call",
        }}
      />
    );
    expect(container.querySelector(".animate-spin")).toBeTruthy();
    expect(container.querySelector(".bg-emerald-500")).toBeNull();
  });

  test("shows green dot when state is result", () => {
    const { container } = render(
      <ToolCallBadge
        toolInvocation={{
          toolName: "file_manager",
          args: { command: "delete", path: "/components/old.jsx" },
          state: "result",
          result: "Deleted",
        }}
      />
    );
    expect(container.querySelector(".bg-emerald-500")).toBeTruthy();
    expect(container.querySelector(".animate-spin")).toBeNull();
  });

  test("shows label for file_manager rename", () => {
    render(
      <ToolCallBadge
        toolInvocation={{
          toolName: "file_manager",
          args: { command: "rename", path: "/components/foo.jsx", new_path: "/components/bar.jsx" },
          state: "result",
          result: "Renamed",
        }}
      />
    );
    expect(screen.getByText("Renaming foo.jsx")).toBeDefined();
  });
});
