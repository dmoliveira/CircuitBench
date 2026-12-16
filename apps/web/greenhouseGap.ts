import image from '../../fixtures/firmware/GreenhouseGap.hex?raw'
import source from '../../fixtures/firmware/GreenhouseGap/GreenhouseGap.ino?raw'
import manifest from '../../fixtures/firmware/manifest.json'

export const delayed = { name: 'GreenhouseGap', image, source, hash: manifest.GreenhouseGap.hex }
