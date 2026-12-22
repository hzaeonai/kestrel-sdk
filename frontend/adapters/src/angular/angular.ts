import {
  afterNextRender,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  defineKestrelElement,
  type CaptchaErrorEvent,
  type FailedEvent,
  type KestrelCaptchaProps,
  type KestrelElement,
  type LoadedEvent,
  type VerifiedEvent,
} from '@hzaeonai/kestrel-web/element';

@Component({
  selector: 'kestrel-verification',
  standalone: true,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <kestrel-captcha #captcha
      (kestrel-verified)="verified.emit($any($event).detail)"
      (kestrel-failed)="failed.emit($any($event).detail)"
      (kestrel-error)="error.emit($any($event).detail)"
      (kestrel-loaded)="loaded.emit($any($event).detail)"
      (kestrel-closed)="closed.emit()"
    ></kestrel-captcha>
  `,
})
export class KestrelCaptchaComponent {
  readonly options = input<KestrelCaptchaProps>({});
  readonly verified = output<VerifiedEvent>();
  readonly failed = output<FailedEvent>();
  readonly error = output<CaptchaErrorEvent>();
  readonly loaded = output<LoadedEvent>();
  readonly closed = output<void>();
  readonly captcha = viewChild<ElementRef<KestrelElement>>('captcha');

  constructor() {
    effect(() => {
      const element = this.captcha()?.nativeElement;
      if (element) element.options = this.options();
    });
    afterNextRender(() => {
      const element = this.captcha()?.nativeElement;
      if (element) element.options = this.options();
      defineKestrelElement();
    });
  }
}
