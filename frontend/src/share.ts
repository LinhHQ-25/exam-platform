import { useEffect, useState } from "react";

import { siteApi } from "./lms";

let known: Promise<string> | null = null;

/** Địa chỉ để đưa cho người khác mở. Khi người dạy mở web ở 127.0.0.1 thì đó là địa chỉ trong mạng Wi-Fi, vì máy khác không vào được 127.0.0.1. */
export function useShareOrigin(): string {
  const [origin, setOrigin] = useState(window.location.origin);
  useEffect(() => {
    let active = true;
    known ??= siteApi.info().then(
      (site) => site.address || window.location.origin,
      () => {
        known = null;
        return window.location.origin;
      },
    );
    void known.then((value) => active && setOrigin(value));
    return () => {
      active = false;
    };
  }, []);
  return origin;
}
