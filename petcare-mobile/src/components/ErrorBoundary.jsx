import { CloudOff } from 'lucide-react-native';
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
        <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center' }}>
          <CloudOff size={30} color={colors.mute} strokeWidth={1.8} />
        </View>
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
