'use client';

import { createElement, useLayoutEffect, useImperativeHandle, useRef, type Ref } from 'react';
import {
  defineKestrelElement,
  KESTREL_TAG,
  type CaptchaErrorEvent,
  type FailedEvent,
  type KestrelCaptchaProps,
  type KestrelElement,
  type LoadedEvent,
  type VerifiedEvent,
} from './element';

export interface ReactKestrelProps extends KestrelCaptchaProps {
  ref?: Ref<KestrelElement>;
  className?: string;
  onVerified?: (result: VerifiedEvent) => void;
  onFailed?: (result: FailedEvent) => void;
  onError?: (result: CaptchaErrorEvent) => void;
  onLoaded?: (result: LoadedEvent) => void;
  onClosed?: () => void;
}

export function KestrelCaptcha({
  ref, className, onVerified, onFailed, onError, onLoaded, onClosed, ...options
}: ReactKestrelProps) {
  const host = useRef<KestrelElement | null>(null);
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const verified = (event: CustomEvent<VerifiedEvent>) => onVerified?.(event.detail);
    const failed = (event: CustomEvent<FailedEvent>) => onFailed?.(event.detail);
    const error = (event: CustomEvent<CaptchaErrorEvent>) => onError?.(event.detail);
    const loaded = (event: CustomEvent<LoadedEvent>) => onLoaded?.(event.detail);
    const closed = () => onClosed?.();
    element.addEventListener('kestrel-verified', verified);
    element.addEventListener('kestrel-failed', failed);
    element.addEventListener('kestrel-error', error);
    element.addEventListener('kestrel-loaded', loaded);
    element.addEventListener('kestrel-closed', closed);

    return () => {
      element.removeEventListener('kestrel-verified', verified as EventListener);
      element.removeEventListener('kestrel-failed', failed as EventListener);
      element.removeEventListener('kestrel-error', error as EventListener);
      element.removeEventListener('kestrel-loaded', loaded as EventListener);
      element.removeEventListener('kestrel-closed', closed);
    };
  }, [onVerified, onFailed, onError, onLoaded, onClosed]);

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    element.options = options;
    defineKestrelElement();
  });

  useImperativeHandle(ref, () => host.current!);
  return createElement(KESTREL_TAG, { className, ref: host });
}
