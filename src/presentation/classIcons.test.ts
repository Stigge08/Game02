import { describe, expect, it, vi } from "vitest";
import { classLabel, createClassIcon } from "./classIcons.js";

type FakeElement = {
  attributes: Map<string, string>;
  children: FakeElement[];
  setAttribute: (name: string, value: string) => void;
  append: (child: FakeElement) => void;
};

function fakeDocument(): { document: Document; elements: FakeElement[] } {
  const elements: FakeElement[] = [];
  const document = {
    createElementNS: vi.fn(() => {
      const element: FakeElement = {
        attributes: new Map(),
        children: [],
        setAttribute(name, value) { this.attributes.set(name, value); },
        append(child) { this.children.push(child); },
      };
      elements.push(element);
      return element;
    }),
  } as unknown as Document;
  return { document, elements };
}

describe("canonical class emblems", () => {
  it.each([
    ["assault", "Assault"],
    ["medic", "Medic"],
    ["support", "Support"],
    ["engineer", "Engineer"],
    ["recon", "Recon"],
  ])("exposes the %s class name to assistive technology", (classId, label) => {
    const { document, elements } = fakeDocument();
    const icon = createClassIcon(document, classId) as unknown as FakeElement;

    expect(classLabel(classId)).toBe(label);
    expect(icon.attributes.get("role")).toBe("img");
    expect(icon.attributes.get("aria-label")).toBe(`${label} class`);
    expect(icon.attributes.get("focusable")).toBe("false");
    expect(icon.children).toHaveLength(1);
    expect(elements).toHaveLength(2);
  });

  it.each(["unrecognized", "__proto__", "toString"])("uses a safe labelled fallback for %s", classId => {
    const { document } = fakeDocument();
    const icon = createClassIcon(document, classId) as unknown as FakeElement;

    expect(classLabel(classId)).toBe("Unknown");
    expect(icon.attributes.get("class")).toBe("class-icon class-icon--assault");
    expect(icon.attributes.get("aria-label")).toBe("Assault class");
  });
});
