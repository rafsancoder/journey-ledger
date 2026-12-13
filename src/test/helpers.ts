import { act } from '@testing-library/react';

/** Navigate like a user would: change the hash and let the hashchange listener fire. */
export function goTo(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

/** Let in-flight requests and the state updates they trigger finish. */
export async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}
