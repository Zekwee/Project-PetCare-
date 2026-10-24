import { Component } from 'react';
import { View } from 'react-native';

import { colors } from '../theme';
import { PrimaryButton, T } from './ui';

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10, backgroundColor: colors.cream }}>
        <T size={40}>😿</T>
        <T w="extra" size={18}>
          Something went wrong
        </T>
        <T w="regular" size={13} color={colors.mute} style={{ textAlign: 'center' }}>
          {String(this.state.error?.message ?? this.state.error)}
        </T>
        <PrimaryButton title="Try again" small onPress={() => this.setState({ error: null })} />
      </View>
    );
  }
}
