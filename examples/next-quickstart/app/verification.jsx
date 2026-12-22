'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { KestrelCaptcha } from '@hzaeonai/kestrel-web/react';
import { confirmationOptions, createConfirmation, loadingConfirmation } from '../../shared/confirmation.js';

export function Verification() {
  const [status, setStatus] = useState(loadingConfirmation);
  const [locale, setLocale] = useState(confirmationOptions.locale);
  const captcha = useRef(null);
  const flow = useRef(null);

  useLayoutEffect(() => {
    const confirmation = createConfirmation(setStatus);
    flow.current = confirmation;
    return () => {
      confirmation.dispose();
      flow.current = null;
    };
  }, []);

  return (
    <>
      <label htmlFor="locale">Challenge language</label>
      <select id="locale" value={locale} disabled={status.busy} onChange={(event) => {
        flow.current?.restart();
        setLocale(event.target.value);
      }}>
        <option value="en-US">English</option>
        <option value="zh-CN">简体中文</option>
      </select>
      <KestrelCaptcha
        {...confirmationOptions}
        locale={locale}
        ref={captcha}
        onLoaded={() => flow.current?.loaded()}
        onVerified={(detail) => flow.current?.verified(detail)}
        onError={(detail) => flow.current?.error(detail)}
      />
      <p role="status">{status.message}</p>
      {status.retry && <button type="button" onClick={() => {
        flow.current?.restart();
        captcha.current?.reset();
      }}>{status.retry}</button>}
    </>
  );
}
