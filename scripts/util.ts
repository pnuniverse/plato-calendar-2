/**
 * 선택자에 해당하는 요소가 나타날 때까지 기다린다.
 * @param { string } selector - 기다릴 요소의 선택자
 * @param { number } timeout - 최대 대기 시간(ms)
 * @returns { Promise<NodeListOf<T>> } - 시간이 초과되면 그 시점의 조회 결과
 */
export const waitForElements = <T extends Element>(
  selector: string,
  timeout = 10_000,
): Promise<NodeListOf<T>> =>
  new Promise((resolve) => {
    const elements = document.querySelectorAll<T>(selector);
    if (elements.length > 0) {
      resolve(elements);
      return;
    }

    let timer: ReturnType<typeof setTimeout>;

    const observer = new MutationObserver(() => {
      const found = document.querySelectorAll<T>(selector);
      if (found.length === 0) return;

      observer.disconnect();
      clearTimeout(timer);
      resolve(found);
    });
    observer.observe(document, { childList: true, subtree: true });

    // 끝내 나타나지 않더라도 동기화가 영영 멈추지 않도록 한다.
    timer = setTimeout(() => {
      observer.disconnect();
      resolve(document.querySelectorAll<T>(selector));
    }, timeout);
  });
