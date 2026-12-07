export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function latestRequest() {
  let active;
  return {
    cancel() {
      active?.abort();
      active = undefined;
    },
    start() {
      active?.abort();
      const request = new AbortController();
      active = request;
      return {signal: request.signal, isCurrent: () => active === request};
    }
  };
}
