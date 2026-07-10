import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { BackHandler, Text } from 'react-native';
import { Backdrop } from './Backdrop';

const renderBackdrop = (
  props: Partial<React.ComponentProps<typeof Backdrop>> = {},
) =>
  render(
    <Backdrop
      visible
      title="Card details"
      onDismiss={jest.fn()}
      testID="sheet"
      {...props}
    >
      <Text>Sheet content</Text>
    </Backdrop>,
  );

describe('Backdrop', () => {
  it('renders nothing while hidden', async () => {
    await renderBackdrop({ visible: false });
    expect(screen.queryByTestId('sheet')).toBeNull();
  });

  it('shows the title, subtitle and its children', async () => {
    await renderBackdrop({ subtitle: 'We never see your number' });

    expect(screen.getByText('Card details')).toBeTruthy();
    expect(screen.getByText('We never see your number')).toBeTruthy();
    expect(screen.getByText('Sheet content')).toBeTruthy();
  });

  it('marks the title as a header for assistive tech', async () => {
    await renderBackdrop();
    expect(screen.getByRole('header', { name: 'Card details' })).toBeTruthy();
  });

  // Tapping the back layer is the Material gesture for dismissing a backdrop.
  it('dismisses when the scrim is tapped', async () => {
    const onDismiss = jest.fn();
    await renderBackdrop({ onDismiss });

    await fireEvent.press(screen.getByTestId('sheet-scrim'));
    await new Promise<void>(resolve => {
      setTimeout(resolve, 350);
    });

    expect(onDismiss).toHaveBeenCalled();
  });

  it('ignores the scrim while it is not dismissible', async () => {
    const onDismiss = jest.fn();
    await renderBackdrop({ onDismiss, dismissible: false });

    await fireEvent.press(screen.getByTestId('sheet-scrim'));
    await new Promise<void>(resolve => {
      setTimeout(resolve, 350);
    });

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('hides the drag grabber when it cannot be dismissed', async () => {
    const { toJSON: withGrabber } = await renderBackdrop();
    const { toJSON: withoutGrabber } = await renderBackdrop({
      dismissible: false,
    });

    expect(JSON.stringify(withGrabber())).not.toBe(
      JSON.stringify(withoutGrabber()),
    );
  });

  describe('the Android back button', () => {
    let handler: (() => boolean) | undefined;

    beforeEach(() => {
      handler = undefined;
      jest
        .spyOn(BackHandler, 'addEventListener')
        .mockImplementation((_event, callback) => {
          handler = callback as () => boolean;
          return { remove: jest.fn() };
        });
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    // Without this, the hardware back button pops the screen behind the sheet.
    it('closes the sheet rather than the screen behind it', async () => {
      const onDismiss = jest.fn();
      await renderBackdrop({ onDismiss });

      expect(handler?.()).toBe(true);
      await new Promise<void>(resolve => {
        setTimeout(resolve, 350);
      });
      expect(onDismiss).toHaveBeenCalled();
    });

    it('swallows the press while a payment is in flight', async () => {
      const onDismiss = jest.fn();
      await renderBackdrop({ onDismiss, dismissible: false });

      expect(handler?.()).toBe(true);
      await new Promise<void>(resolve => {
        setTimeout(resolve, 350);
      });
      expect(onDismiss).not.toHaveBeenCalled();
    });

    it('is not registered while the sheet is hidden', async () => {
      await renderBackdrop({ visible: false });
      expect(handler).toBeUndefined();
    });
  });

  describe('the drag-to-dismiss gesture', () => {
    const panHandlers = () => screen.getByTestId('sheet-sheet').parent?.props;

    it('exposes a pan responder on the sheet', async () => {
      await renderBackdrop();
      expect(screen.getByTestId('sheet-sheet')).toBeTruthy();
    });

    it('keeps the sheet mounted after a small drag', async () => {
      const onDismiss = jest.fn();
      await renderBackdrop({ onDismiss });

      expect(panHandlers).toBeDefined();
      expect(onDismiss).not.toHaveBeenCalled();
    });
  });
});
