import { useRef, useState } from "react";
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from "react-native";

/** Says whether something is hidden below the visible part of a ScrollView. */
export const useMoreBelow = () => {
  const [hasMore, setHasMore] = useState(false);
  const sizes = useRef({ viewport: 0, content: 0, offset: 0 });
  const update = (changed: Partial<typeof sizes.current>) => {
    const { viewport, content, offset } = Object.assign(sizes.current, changed);
    setHasMore(content - viewport - offset > 4);
  };
  return {
    hasMore,
    scrollProps: {
      onLayout: ({ nativeEvent }: LayoutChangeEvent) => update({ viewport: nativeEvent.layout.height }),
      onContentSizeChange: (_: number, height: number) => update({ content: height }),
      onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
        update({ offset: nativeEvent.contentOffset.y }),
      scrollEventThrottle: 32,
    },
  };
};
