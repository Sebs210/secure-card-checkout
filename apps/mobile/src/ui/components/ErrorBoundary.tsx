import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { palette, spacing, typography } from '../theme';
import { Button } from './Button';

interface Props {
  children: React.ReactNode;
  onReset?: () => void;
}

interface State {
  error: Error | null;
}

/**
 * The last line of defence for "crashes are not allowed".
 *
 * A render error anywhere below this point would otherwise take the whole app
 * down to a white screen. Here it becomes a screen the user can recover from.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Somewhere to attach Crashlytics/Sentry. Never swallow it silently.
    console.error('Unhandled render error', error, info.componentStack);
  }

  private handleReset = (): void => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render(): React.ReactNode {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <View style={styles.container} testID="error-boundary">
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          The app hit an unexpected problem. Your payment, if any, was not
          affected — it is tracked on our servers.
        </Text>
        <Button
          label="Back to the store"
          onPress={this.handleReset}
          testID="error-reset"
        />
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.lg,
    backgroundColor: palette.surface,
  },
  title: {
    fontSize: typography.title.size,
    fontWeight: typography.title.weight,
    color: palette.ink,
  },
  body: {
    fontSize: typography.body.size,
    lineHeight: typography.body.lineHeight,
    color: palette.inkMuted,
  },
});
