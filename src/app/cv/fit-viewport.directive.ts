import { AfterViewInit, Directive, ElementRef, NgZone, OnDestroy, Renderer2 } from '@angular/core';

/** Size the native PDF viewport using the browser window, not the physical screen. */
@Directive({ selector: '[appFitViewport]' })
export class FitViewportDirective implements AfterViewInit, OnDestroy {
  private observer: ResizeObserver;
  private frame: number;
  private height = 0;
  private readonly schedule = () => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.resize());
  };
  constructor(private element: ElementRef<HTMLElement>, private renderer: Renderer2, private zone: NgZone) {}
  ngAfterViewInit() {
    this.zone.runOutsideAngular(() => {
      window.addEventListener('resize', this.schedule);
      window.visualViewport?.addEventListener('resize', this.schedule);
      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(this.schedule);
        // Covers header wrapping, the navigation menu and loading messages.
        this.observer.observe(this.element.nativeElement.closest('main'));
        const header = document.querySelector('.site-header');
        if (header) this.observer.observe(header);
      }
      this.schedule();
    });
  }
  private resize() {
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const top = this.element.nativeElement.getBoundingClientRect().top + window.scrollY;
    const height = Math.max(160, Math.floor(viewportHeight - top - 12));
    if (height !== this.height) {
      this.height = height;
      this.renderer.setStyle(this.element.nativeElement, 'height', `${height}px`);
    }
  }
  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    window.removeEventListener('resize', this.schedule);
    window.visualViewport?.removeEventListener('resize', this.schedule);
  }
}
