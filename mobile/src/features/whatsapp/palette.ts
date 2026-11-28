/**
 * Chat colours. The header uses Threadline Teal; bubbles follow the familiar chat-app
 * conventions so makers recognise the screen as the WhatsApp conversation it previews.
 */
export interface WaPalette {
  header: string; onHeader: string; wallpaper: string; mine: string; theirs: string; text: string; meta: string; tick: string;
  link: string; button: string; buttonPressed: string; system: string; systemText: string; composer: string; send: string; imageBg: string; divider: string; sheetText: string;
}

export const waLight: WaPalette = {
  header: '#0F5D6C', onHeader: '#FFFFFF', wallpaper: '#EFE6DA', mine: '#D9FDD3', theirs: '#FFFFFF', text: '#111B21', meta: '#667781', tick: '#53BDEB',
  link: '#0F5D6C', button: '#0F5D6C', buttonPressed: '#F0F2F5', system: '#FFF3C4', systemText: '#54656F', composer: '#FFFFFF', send: '#0F5D6C', imageBg: '#E9DCC0', divider: '#E9EDEF', sheetText: '#111B21',
};

export const waDark: WaPalette = {
  header: '#0F5D6C', onHeader: '#FFFFFF', wallpaper: '#0B141A', mine: '#005C4B', theirs: '#1F2C34', text: '#E9EDEF', meta: '#8696A0', tick: '#53BDEB',
  link: '#7FD1DF', button: '#7FD1DF', buttonPressed: '#2A3942', system: '#182229', systemText: '#8696A0', composer: '#1F2C34', send: '#0F5D6C', imageBg: '#2A3942', divider: '#2A3942', sheetText: '#E9EDEF',
};
