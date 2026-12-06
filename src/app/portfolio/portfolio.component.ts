import { Component, ElementRef, Input, ViewChild } from '@angular/core';
import {
  siAngular, siClaude, siCss, siHtml5, siJavascript, siNextdotjs,
  siNodedotjs, siReact, siReactivex, siRedux, siTypescript
} from 'simple-icons';

@Component({
  selector: 'app-portfolio',
  templateUrl: './portfolio.component.html',
  styleUrls: ['./portfolio.component.scss'],
  standalone: false
})
export class PortfolioComponent {
  @Input() portfolio: any;
  @ViewChild('carousel') carousel!: ElementRef<HTMLElement>;
  view: 'carousel' | 'stacked' = 'carousel';
  readonly claudeIcon = siClaude;

  private readonly technologyIcons: Record<string, typeof siJavascript> = {
    javascript: siJavascript,
    typescript: siTypescript,
    angular: siAngular,
    angular21: siAngular,
    redux: siRedux,
    rxjs: siReactivex,
    nodejs: siNodedotjs,
    html5: siHtml5,
    css3: siCss,
    nextjs: siNextdotjs,
    reactjs: siReact
  };

  technologyIcon(name: string): typeof siJavascript | undefined {
    return this.technologyIcons[name.toLowerCase().replace(/[^a-z0-9]/g, '')];
  }

  technologyColor(icon: typeof siJavascript): string {
    if (icon === siAngular) return '#dd0031';
    if (icon === siCss) return '#1572b6';
    if (icon === siNextdotjs) return 'var(--black)';
    return `#${icon.hex}`;
  }

  toggleView(): void {
    this.view = this.view === 'carousel' ? 'stacked' : 'carousel';
  }

  moveCarousel(direction: -1 | 1): void {
    const track = this.carousel.nativeElement;
    const cards = track.querySelectorAll<HTMLElement>('.project-card');
    const maxScroll = track.scrollWidth - track.clientWidth;
    const step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : track.clientWidth;
    const atStart = track.scrollLeft <= 1;
    const atEnd = track.scrollLeft >= maxScroll - 1;
    const left = direction === 1 && atEnd ? 0
      : direction === -1 && atStart ? maxScroll
      : track.scrollLeft + direction * step;
    track.scrollTo({ left, behavior: 'auto' });
  }
}
