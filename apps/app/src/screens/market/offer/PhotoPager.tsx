import { type ReactNode, type RefObject, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  type StyleProp,
  View,
  type ViewStyle,
} from "react-native";
import type { Photo } from "@/model";

/** Photos next to each other, one at a time. Only the one in view and its neighbours load. */
export function PhotoPager({
  photos,
  index,
  onIndex,
  width,
  scrolls = true,
  scrollRef,
  style,
  children,
}: {
  readonly photos: readonly Photo[];
  readonly index: number;
  readonly onIndex: (index: number) => void;
  readonly width: number;
  readonly scrolls?: boolean;
  readonly scrollRef?: RefObject<ScrollViewInstance | null>;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: (photo: Photo, index: number) => ReactNode;
}) {
  const [start] = useState(index);
  const own = useRef<ScrollViewInstance>(null);
  const pager = scrollRef ?? own;
  const showSame = useEffectEvent((page: number) => pager.current?.scrollTo({ x: index * page, animated: false }));
  // The web ignores contentOffset, and in a window of another width the same photo has to stay.
  useLayoutEffect(() => showSame(width), [width]);
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(nativeEvent.contentOffset.x / Math.max(1, width));
    if (next !== index && next >= 0 && next < photos.length) onIndex(next);
  };
  return (
    <ScrollView
      ref={pager}
      horizontal
      pagingEnabled
      bounces={photos.length > 1}
      scrollEnabled={scrolls && photos.length > 1}
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={32}
      onScroll={onScroll}
      contentOffset={{ x: start * width, y: 0 }}
      style={style}
    >
      {photos.map((photo, place) => (
        <View key={photo.id} style={{ width }}>
          {Math.abs(place - index) <= 1 && children(photo, place)}
        </View>
      ))}
    </ScrollView>
  );
}
