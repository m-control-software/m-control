import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app';

describe('the page', () => {
  it('says whose page it is', () => {
    const page = TestBed.createComponent(App).nativeElement as HTMLElement;
    expect(page.textContent).toContain('m-control');
  });
});
