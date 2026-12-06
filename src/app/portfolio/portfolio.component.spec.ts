/// <reference types="jasmine" />

import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PortfolioComponent } from './portfolio.component';

describe('PortfolioComponent', () => {
  let component: PortfolioComponent;
  let fixture: ComponentFixture<PortfolioComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PortfolioComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(PortfolioComponent);
    component = fixture.componentInstance;
    component.portfolio = {
      title: 'portfolio',
      projList: [
        { imageUrl: 'img-1.jpg', projName: 'Project 1' },
        { imageUrl: 'img-2.jpg', projName: 'Project 2' },
        { imageUrl: 'img-3.jpg', projName: 'Project 3' },
        { imageUrl: 'img-4.jpg', projName: 'Project 4' },
        { imageUrl: 'img-5.jpg', projName: 'Project 5' },
        { imageUrl: 'img-6.jpg', projName: 'Project 6' },
        { imageUrl: 'img-7.jpg', projName: 'Project 7' },
        { imageUrl: 'img-8.jpg', projName: 'Project 8' },
        { imageUrl: 'img-9.jpg', projName: 'Project 9' },
        { imageUrl: 'img-10.jpg', projName: 'Project 10' }
      ]
    };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the technology section title and technology names', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Frameworks & technologies');
    expect(compiled.textContent).toContain('modern web applications');
    expect(compiled.textContent).toContain('Project 1');
    expect(compiled.textContent).toContain('Project 2');
  });

  it('should show the number of project cards', () => {
    const cards = fixture.nativeElement.querySelectorAll('.project-card');
    expect(cards.length).toBe(12);
    expect(fixture.nativeElement.querySelectorAll('.project-number').length).toBe(0);
    expect(cards[10].textContent).toContain('Claude');
    expect(cards[0].textContent).toContain('Technology');
    expect(cards[11].textContent).toContain('Generative AI');
    expect(fixture.nativeElement.textContent).toContain('12 technologies');
  });

  it('makes each technology card focusable and identifies it by name', () => {
    const cards = fixture.nativeElement.querySelectorAll('.project-card') as NodeListOf<HTMLElement>;
    cards.forEach(card => {
      expect(card.tabIndex).toBe(0);
      expect(card.getAttribute('aria-labelledby')).toBe(card.querySelector('h3')?.id ?? null);
    });
  });

  it('uses a transparent icon for known technologies and keeps unknown images', () => {
    fixture.componentRef.setInput('portfolio', {
      projList: [
        { imageUrl: 'js.jpg', projName: 'Java Script' },
        { imageUrl: 'custom.jpg', projName: 'Custom technology' }
      ]
    });
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.project-card') as NodeListOf<HTMLElement>;
    expect(cards[0].querySelector('svg path')?.getAttribute('d')).toBeTruthy();
    expect(cards[0].querySelector<SVGElement>('svg')?.style.getPropertyValue('--icon-color')).toBe('#F7DF1E');
    expect(cards[0].querySelector('img')).toBeNull();
    expect(cards[1].querySelector('img')?.getAttribute('src')).toBe('custom.jpg');
    expect(cards[2].querySelector('svg path')?.getAttribute('d')).toBeTruthy();
    expect(cards[3].querySelector('svg')).not.toBeNull();
  });

  it('moves one card at a time and wraps at either end', () => {
    const track = fixture.nativeElement.querySelector('#technology-carousel') as HTMLElement;
    const cards = track.querySelectorAll<HTMLElement>('.project-card');
    Object.defineProperties(track, {
      clientWidth: { value: 300 },
      scrollWidth: { value: 1200 },
      scrollLeft: { value: 0, writable: true }
    });
    Object.defineProperty(cards[0], 'offsetLeft', { value: 10 });
    Object.defineProperty(cards[1], 'offsetLeft', { value: 110 });
    const scrollTo = spyOn(track, 'scrollTo');

    component.moveCarousel(1);
    expect(scrollTo.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ left: 100, behavior: 'auto' }));
    component.moveCarousel(-1);
    expect(scrollTo.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ left: 900, behavior: 'auto' }));
    track.scrollLeft = 900;
    component.moveCarousel(1);
    expect(scrollTo.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ left: 0, behavior: 'auto' }));
  });

  it('switches between carousel and stacked views without losing cards', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const toggle = compiled.querySelector<HTMLButtonElement>('.view-toggle')!;
    const track = compiled.querySelector<HTMLElement>('#technology-carousel')!;

    expect(toggle.getAttribute('aria-label')).toBe('Switch to stacked grid view');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(toggle.textContent?.trim()).toBe('');
    expect(track.getAttribute('aria-label')).toBe('Technology carousel');
    expect(compiled.querySelectorAll('.carousel-control').length).toBe(2);

    toggle.click();
    fixture.detectChanges();

    expect(toggle.getAttribute('aria-label')).toBe('Switch to carousel view');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.classList.contains('stacked-view-active')).toBeTrue();
    expect(track.classList.contains('stacked-view')).toBeTrue();
    expect(track.getAttribute('aria-label')).toBe('Technology grid');
    expect(track.hasAttribute('tabindex')).toBeFalse();
    expect(compiled.querySelectorAll('.carousel-control').length).toBe(0);
    expect(track.querySelectorAll('.project-card').length).toBe(12);

    toggle.click();
    fixture.detectChanges();

    expect(toggle.getAttribute('aria-label')).toBe('Switch to stacked grid view');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(track.classList.contains('stacked-view')).toBeFalse();
    expect(track.tabIndex).toBe(0);
    expect(compiled.querySelectorAll('.carousel-control').length).toBe(2);
    expect(track.querySelectorAll('.project-card').length).toBe(12);
  });

  it('should render available projects without requiring ten entries', () => {
    fixture.componentRef.setInput('portfolio', {
      ...component.portfolio,
      projList: [{ imageUrl: 'img-1.jpg', projName: 'Only project' }]
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelectorAll('.project-card').length).toBe(3);
    expect(compiled.textContent).toContain('Only project');
    expect(compiled.textContent).toContain('3 technologies');
  });
});
