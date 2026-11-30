import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { MediaKind } from '../lib/db';

interface Props {
  uri: string;
  kind: MediaKind;
  style?: StyleProp<ViewStyle>;
}

/** GIF/zdjęcie albo wideo zapętlone i wyciszone. */
export function MediaView({ uri, kind, style }: Props) {
  return (
    <View style={[styles.fill, style]}>
      {kind === 'video' ? (
        <LoopingVideo key={uri} uri={uri} />
      ) : (
        <Image source={{ uri }} style={styles.fill} contentFit="contain" autoplay />
      )}
    </View>
  );
}

function LoopingVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return (
    <VideoView
      player={player}
      style={styles.fill}
      contentFit="contain"
      nativeControls={false}
    />
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
});
