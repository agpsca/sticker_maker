export async function toggleGalleryAudio(player: HTMLAudioElement, url: string) {
  if (player.getAttribute('src') !== url) player.src = url;
  else if (!player.paused) {
    player.pause();
    return;
  }
  await player.play();
}
