import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { DreamHomeComponent } from './dream-home.component';

describe('DreamHomeComponent', () => {
  it('shows the isolated walkthrough and a back link', () => {
    TestBed.configureTestingModule({
      declarations: [DreamHomeComponent],
      imports: [RouterTestingModule]
    });
    const fixture = TestBed.createComponent(DreamHomeComponent);
    fixture.detectChanges();

    const frame = fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    expect(frame.title).toBe('Dream Home 3D walkthrough');
    expect(frame.getAttribute('src')).toBe('assets/dream-home/walkthrough.html');
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/');
    fixture.destroy();
  });
});
