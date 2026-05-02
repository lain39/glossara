export function createLatestTaskGuard() {
  let currentToken = 0;
  return {
    next() {
      currentToken += 1;
      return currentToken;
    },
    isCurrent(token) {
      return token === currentToken;
    }
  };
}
