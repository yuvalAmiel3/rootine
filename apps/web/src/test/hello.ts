// A text matcher for the "Hello, <name>" title. The name is user-entered text, so it is rendered
// inside <bdi>, which getByText does not see through. This matches the element that holds
// "Hello, " as its own text and whose full text is "Hello, <name>", so negative checks
// (queryByText(hello('Ada')) is null) still fail when the title is shown.
export const hello = (name: string) => (_content: string, element: Element | null) =>
  Boolean(
    element &&
      element.textContent === `Hello, ${name}` &&
      Array.from(element.childNodes).some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.startsWith('Hello, '),
      ),
  );
