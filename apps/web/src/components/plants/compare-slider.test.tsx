import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { CompareSlider } from './compare-slider';

const before = { url: '/old.jpg', alt: 'Monty 3 weeks ago', label: '3 WEEKS AGO' };
const after = { url: '/new.jpg', alt: 'Monty today', label: 'TODAY' };

// jsdom has no layout: say where the frame is (left 20, 200 wide), like a browser would.
const renderSlider = (props: { dimBefore?: boolean } = {}) => {
  const view = render(<CompareSlider before={before} after={after} {...props} />);
  const frame = screen.getByTestId('compare-frame');
  frame.getBoundingClientRect = () => ({ left: 20, width: 200, right: 220, top: 0, bottom: 330, height: 330, x: 20, y: 0, toJSON: () => ({}) });
  return { ...view, frame };
};
const handle = () => screen.getByRole('slider', { name: 'Drag to compare' });
const clip = () => screen.getByAltText(before.alt).style.clipPath;

describe('CompareSlider', () => {
  it('shows the older photo on the left and the newer on the right, with their labels', () => {
    renderSlider();

    expect(screen.getByAltText('Monty 3 weeks ago')).toHaveAttribute('src', '/old.jpg');
    expect(screen.getByAltText('Monty today')).toHaveAttribute('src', '/new.jpg');
    expect(screen.getByText('3 WEEKS AGO')).toBeVisible();
    expect(screen.getByText('TODAY')).toBeVisible();
  });

  it('starts in the middle', () => {
    renderSlider();

    expect(handle()).toHaveAttribute('aria-valuenow', '50');
    expect(handle().style.left).toBe('50%');
    expect(clip()).toBe('inset(0px 50% 0px 0px)');
  });

  it('moves the divider to where the pointer goes down, measured from the frame', async () => {
    const { frame } = renderSlider();

    await userEvent.pointer({ keys: '[MouseLeft>]', target: frame, coords: { clientX: 70 } }); // 50px into 200 = 25%

    expect(handle()).toHaveAttribute('aria-valuenow', '25');
    expect(clip()).toBe('inset(0px 75% 0px 0px)');
  });

  it('follows the pointer while it is down, and stops following when it is released', async () => {
    const { frame } = renderSlider();

    await userEvent.pointer([
      { keys: '[MouseLeft>]', target: frame, coords: { clientX: 20 } },
      { target: frame, coords: { clientX: 120 } },
      { keys: '[/MouseLeft]', target: frame, coords: { clientX: 120 } },
    ]);
    expect(handle()).toHaveAttribute('aria-valuenow', '50');
    await userEvent.pointer({ target: frame, coords: { clientX: 220 } }); // moves with no button down

    expect(handle()).toHaveAttribute('aria-valuenow', '50');
  });

  it('does not move when the pointer only moves over it', async () => {
    const { frame } = renderSlider();

    await userEvent.pointer({ target: frame, coords: { clientX: 40 } });

    expect(handle()).toHaveAttribute('aria-valuenow', '50');
  });

  it('stops at the edges of the frame', async () => {
    const { frame } = renderSlider();

    await userEvent.pointer({ keys: '[MouseLeft>]', target: frame, coords: { clientX: 900 } });
    expect(handle()).toHaveAttribute('aria-valuenow', '100');
    await userEvent.pointer({ keys: '[/MouseLeft]' });
    await userEvent.pointer({ keys: '[MouseLeft>]', target: frame, coords: { clientX: -50 } });

    expect(handle()).toHaveAttribute('aria-valuenow', '0');
  });

  describe('keyboard', () => {
    it('is a slider from 0 to 100 that can be focused, and says what it shows', async () => {
      renderSlider();
      await userEvent.tab();

      expect(handle()).toHaveFocus();
      expect(handle()).toHaveAttribute('aria-valuemin', '0');
      expect(handle()).toHaveAttribute('aria-valuemax', '100');
      expect(handle()).toHaveAttribute('aria-valuetext', '50% of the older photo, 3 weeks ago');
    });

    it('moves by 5% with the arrow keys', async () => {
      renderSlider();
      await userEvent.tab();

      await userEvent.keyboard('{ArrowRight}{ArrowRight}');
      expect(handle()).toHaveAttribute('aria-valuenow', '60');
      await userEvent.keyboard('{ArrowLeft}');

      expect(handle()).toHaveAttribute('aria-valuenow', '55');
    });

    it('goes to either side with Home and End, and never past them', async () => {
      renderSlider();
      await userEvent.tab();

      await userEvent.keyboard('{End}{ArrowRight}');
      expect(handle()).toHaveAttribute('aria-valuenow', '100');
      await userEvent.keyboard('{Home}{ArrowLeft}');

      expect(handle()).toHaveAttribute('aria-valuenow', '0');
    });
  });

  it('dims the older photo only when asked to (when its scan found a problem)', () => {
    const { rerender } = renderSlider();
    expect(screen.getByAltText(before.alt)).not.toHaveClass('sepia-[0.2]');

    rerender(<CompareSlider before={before} after={after} dimBefore />);

    expect(screen.getByAltText(before.alt)).toHaveClass('sepia-[0.2]');
  });
});
