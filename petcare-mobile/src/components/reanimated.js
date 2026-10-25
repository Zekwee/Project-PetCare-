import React, { useEffect, useState } from 'react';
import { Platform, TurboModuleRegistry, View } from 'react-native';

let reanimatedMod = null;

function canInitNativeReanimated() {
  if (Platform.OS === 'web') return true;
  try {
    const workletsTurbo = TurboModuleRegistry.get('WorkletsModule');
    const reanimatedTurbo = TurboModuleRegistry.get('ReanimatedModule');
    if (!workletsTurbo || !reanimatedTurbo) {
      return false;
    }
    if (globalThis.__RUNTIME_KIND === undefined) {
      globalThis.__RUNTIME_KIND = 1;
    }
    if (globalThis.__workletsModuleProxy === undefined) {
      workletsTurbo.installTurboModule(false);
    }
    return globalThis.__workletsModuleProxy !== undefined;
  } catch {
    return false;
  }
}

if (canInitNativeReanimated()) {
  try {
    reanimatedMod = require('react-native-reanimated');
  } catch {
    reanimatedMod = null;
  }
}

export const hasNativeReanimated = Boolean(reanimatedMod);

const activeTrackStack = [];

function createFallbackSharedValue(initialValue) {
  const listeners = new Set();
  let current = initialValue;
  let rafId = null;
  let timerId = null;

  const stop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const notify = () => {
    listeners.forEach((fn) => fn());
  };

  const runDescriptor = (desc, onDone) => {
    if (!desc || typeof desc !== 'object' || !desc.__anim) {
      current = desc;
      notify();
      if (onDone) onDone();
      return;
    }

    if (desc.__anim === 'delay') {
      timerId = setTimeout(() => {
        timerId = null;
        runDescriptor(desc.next, onDone);
      }, Math.max(0, desc.delay || 0));
      return;
    }

    if (desc.__anim === 'sequence') {
      const steps = [...(desc.steps || [])];
      const nextStep = () => {
        if (!steps.length) {
          if (onDone) onDone();
          return;
        }
        runDescriptor(steps.shift(), nextStep);
      };
      nextStep();
      return;
    }

    const from = typeof current === 'number' ? current : 0;
    const to = typeof desc.toValue === 'number' ? desc.toValue : 0;
    const duration = Math.max(16, desc.duration ?? 250);
    const ease = desc.easing || ((t) => 1 - Math.pow(1 - t, 3));
    const start = Date.now();

    const tick = () => {
      const elapsed = Date.now() - start;
      const t = Math.min(1, elapsed / duration);
      const progressed = ease(t);
      current = from + (to - from) * progressed;
      notify();
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
        current = to;
        notify();
        if (onDone) onDone();
      }
    };

    rafId = requestAnimationFrame(tick);
  };

  const sv = {
    __subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    __stop: stop,
    get value() {
      const tracker = activeTrackStack[activeTrackStack.length - 1];
      if (tracker) tracker.add(sv);
      return current;
    },
    set value(next) {
      stop();
      runDescriptor(next);
    },
  };

  return sv;
}

function useFallbackSharedValue(initialValue) {
  const [sv] = useState(() => createFallbackSharedValue(initialValue));
  useEffect(() => () => sv.__stop(), [sv]);
  return sv;
}

const CSS_TRANSITION_KEYS = [
  'transitionProperty',
  'transitionDuration',
  'transitionTimingFunction',
  'transitionDelay',
];

function stripCssTransitionProps(styleObj) {
  if (!styleObj) return styleObj;
  if (Array.isArray(styleObj)) {
    return styleObj.map(stripCssTransitionProps);
  }
  if (typeof styleObj !== 'object') return styleObj;
  const cleaned = { ...styleObj };
  for (const key of CSS_TRANSITION_KEYS) {
    delete cleaned[key];
  }
  return cleaned;
}

function useFallbackAnimatedStyle(updater) {
  const [, setTick] = useState(0);
  const [tracked] = useState(() => new Set());

  const compute = () => {
    const deps = new Set();
    activeTrackStack.push(deps);
    try {
      const raw = updater();
      tracked.clear();
      deps.forEach((d) => tracked.add(d));
      return stripCssTransitionProps(raw);
    } finally {
      activeTrackStack.pop();
    }
  };

  const style = compute();

  useEffect(() => {
    const unsubs = [];
    tracked.forEach((sv) => {
      if (sv && typeof sv.__subscribe === 'function') {
        unsubs.push(sv.__subscribe(() => setTick((n) => n + 1)));
      }
    });
    return () => {
      unsubs.forEach((u) => u());
    };
  });

  return style;
}

function fallbackWithTiming(toValue, config) {
  return {
    __anim: 'timing',
    toValue,
    duration: config?.duration ?? 250,
    easing: config?.easing,
  };
}

function fallbackWithSpring(toValue, config) {
  return {
    __anim: 'spring',
    toValue,
    duration: config?.duration ?? 300,
    easing: (t) => 1 - Math.pow(1 - t, 3),
  };
}

function fallbackWithDelay(delay, next) {
  return {
    __anim: 'delay',
    delay,
    next,
  };
}

function fallbackWithSequence(...steps) {
  return {
    __anim: 'sequence',
    steps,
  };
}

const fallbackEasing = {
  quad: (t) => t * t,
  cubic: (t) => t * t * t,
  out: (fn) => (t) => 1 - fn(1 - t),
  bezier: () => (t) => 1 - Math.pow(1 - t, 3),
};

const FallbackAnimatedView = React.forwardRef(({ style, ...props }, ref) => (
  <View ref={ref} style={stripCssTransitionProps(style)} {...props} />
));
FallbackAnimatedView.displayName = 'AnimatedView';

const FallbackAnimated = {
  View: FallbackAnimatedView,
};

const Animated = reanimatedMod ? reanimatedMod.default || reanimatedMod : FallbackAnimated;

export const Easing = reanimatedMod?.Easing || fallbackEasing;
export const useSharedValue = reanimatedMod?.useSharedValue || useFallbackSharedValue;
export const useAnimatedStyle = reanimatedMod?.useAnimatedStyle || useFallbackAnimatedStyle;
export const withTiming = reanimatedMod?.withTiming || fallbackWithTiming;
export const withSpring = reanimatedMod?.withSpring || fallbackWithSpring;
export const withDelay = reanimatedMod?.withDelay || fallbackWithDelay;
export const withSequence = reanimatedMod?.withSequence || fallbackWithSequence;

export default Animated;
