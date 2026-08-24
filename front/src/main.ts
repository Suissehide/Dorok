import { Application, TextureSource } from 'pixi.js'
import './styles/main.css'

// §4.3 : échelle entière et filtrage au plus proche. Le pack Tiny Swords a des
// contours noirs épais — la moindre interpolation les fait baver, et on le voit.
TextureSource.defaultOptions.scaleMode = 'nearest'

async function boot(): Promise<void> {
  const app = new Application()
  await app.init({
    background: '#2e6f9e',
    resizeTo: window,
    roundPixels: true,
    antialias: false,
  })
  const host = document.querySelector('#app')
  if (host === null) {
    throw new Error('#app est absent de index.html')
  }
  host.appendChild(app.canvas)
}

void boot()
