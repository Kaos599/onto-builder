import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const OUT_DIR = path.resolve(process.cwd(), 'public', 'sample-pack');
fs.mkdirSync(path.join(OUT_DIR, 'backdrops'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'products'), { recursive: true });

const BACKDROPS = [
  {
    file: 'travertine_01.png',
    bgTop: '#EAE2D6',
    bgBottom: '#D6C9B8',
    pedestalTop: '#EFE8DC',
    pedestalFront: '#C8B9A6',
    shadowAngle: 0.25,
    accent: 'rgba(182, 152, 118, 0.22)',
  },
  {
    file: 'sage_studio.png',
    bgTop: '#E1E8E0',
    bgBottom: '#C8D4C5',
    pedestalTop: '#ECF0EB',
    pedestalFront: '#AEBCA9',
    shadowAngle: -0.2,
    accent: 'rgba(116, 138, 114, 0.20)',
  },
  {
    file: 'terracotta_linen.png',
    bgTop: '#F0DFD3',
    bgBottom: '#DFC3B0',
    pedestalTop: '#F6EAE2',
    pedestalFront: '#CCA892',
    shadowAngle: 0.18,
    accent: 'rgba(191, 128, 96, 0.22)',
  },
];

const PRODUCTS = [
  {
    file: 'oat_cleanser.png',
    width: 720,
    height: 920,
    paddingLeft: 80,
    paddingRight: 80,
    shape: 'pump-bottle',
    bodyColor: '#6E3B18',
    highlightColor: '#A8622E',
    labelBg: '#F6F1E7',
    brand: 'nova',
    sub: 'OAT CLEANSER',
    capColor: '#1E1B18',
  },
  {
    file: 'lumen_serum.png',
    width: 640,
    height: 960,
    paddingLeft: 180, // Intentional asymmetric transparent margin to prove alpha-trim centering!
    paddingRight: 40,
    shape: 'dropper',
    bodyColor: '#2D4E42',
    highlightColor: '#568070',
    labelBg: '#FAF7F0',
    brand: 'lumen',
    sub: 'VITAMIN C SERUM',
    capColor: '#1C1917',
  },
  {
    file: 'solis_cream.png',
    width: 820,
    height: 680,
    paddingLeft: 70,
    paddingRight: 70,
    shape: 'jar',
    bodyColor: '#D9C5AD',
    highlightColor: '#F3E7D8',
    labelBg: '#1F1C19',
    brand: 'solis',
    sub: 'BARRIER CREAM',
    capColor: '#A67C52',
    darkLabel: true,
  },
  {
    file: 'flora_mist.png',
    width: 520,
    height: 1120, // Tall vertical aspect ratio for non-fitting slot stress test
    paddingLeft: 60,
    paddingRight: 60,
    shape: 'tall-mist',
    bodyColor: '#8B4A32',
    highlightColor: '#BE7559',
    labelBg: '#FBF8F3',
    brand: 'flora',
    sub: 'NEROLI MIST',
    capColor: '#292524',
  },
  {
    file: 'terra_balm.png',
    width: 740,
    height: 880,
    paddingLeft: 75,
    paddingRight: 75,
    shape: 'tube',
    bodyColor: '#3C463B',
    highlightColor: '#667464',
    labelBg: '#F2ECE1',
    brand: 'terra',
    sub: 'CLAY MASK',
    capColor: '#1B1917',
  },
];

async function findChromiumExecutable() {
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const pwDir = path.join(localAppData, 'ms-playwright');
    if (fs.existsSync(pwDir)) {
      const dirs = fs
        .readdirSync(pwDir)
        .filter((d) => d.startsWith('chromium-'))
        .sort()
        .reverse();
      for (const d of dirs) {
        const exe = path.join(pwDir, d, 'chrome-win64', 'chrome.exe');
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  return undefined;
}

async function run() {
  const executablePath = await findChromiumExecutable();
  const browser = await chromium.launch(
    executablePath ? { executablePath } : undefined
  );
  const page = await browser.newPage();

  for (const b of BACKDROPS) {
    const dataUrl = await page.evaluate((cfg) => {
      const c = document.createElement('canvas');
      c.width = 1080;
      c.height = 1080;
      const ctx = c.getContext('2d');

      const grad = ctx.createLinearGradient(0, 0, 0, 1080);
      grad.addColorStop(0, cfg.bgTop);
      grad.addColorStop(0.68, cfg.bgBottom);
      grad.addColorStop(1, cfg.pedestalFront);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1080);

      // Soft sunlight diagonal beam
      ctx.save();
      ctx.translate(540, 320);
      ctx.rotate(cfg.shadowAngle);
      const beam = ctx.createLinearGradient(-450, -400, 450, 400);
      beam.addColorStop(0, 'rgba(255, 252, 245, 0.42)');
      beam.addColorStop(0.5, 'rgba(255, 252, 245, 0.14)');
      beam.addColorStop(1, 'rgba(255, 252, 245, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(-700, -500, 1400, 900);
      ctx.restore();

      // Tabletop horizon
      ctx.fillStyle = 'rgba(0,0,0,0.04)';
      ctx.fillRect(0, 760, 1080, 320);

      // Pedestal shadow
      const pShadow = ctx.createRadialGradient(540, 910, 40, 540, 910, 310);
      pShadow.addColorStop(0, 'rgba(40, 30, 22, 0.22)');
      pShadow.addColorStop(1, 'rgba(40, 30, 22, 0)');
      ctx.fillStyle = pShadow;
      ctx.fillRect(200, 820, 680, 180);

      // Pedestal cylinder
      const pedGrad = ctx.createLinearGradient(340, 760, 740, 760);
      pedGrad.addColorStop(0, cfg.pedestalFront);
      pedGrad.addColorStop(0.35, cfg.pedestalTop);
      pedGrad.addColorStop(1, cfg.pedestalFront);
      ctx.fillStyle = pedGrad;
      ctx.fillRect(340, 785, 400, 145);

      // Pedestal top ellipse
      ctx.beginPath();
      ctx.ellipse(540, 785, 200, 34, 0, 0, Math.PI * 2);
      ctx.fillStyle = cfg.pedestalTop;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Pedestal bottom ellipse
      ctx.beginPath();
      ctx.ellipse(540, 930, 200, 34, 0, 0, Math.PI * 2);
      ctx.fillStyle = cfg.pedestalFront;
      ctx.fill();

      // Subtle architectural arch accent
      ctx.strokeStyle = cfg.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(540, 520, 340, Math.PI, 0);
      ctx.stroke();

      return c.toDataURL('image/png');
    }, b);

    const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT_DIR, 'backdrops', b.file), buf);
  }

  for (const p of PRODUCTS) {
    const dataUrl = await page.evaluate((cfg) => {
      const c = document.createElement('canvas');
      c.width = cfg.width;
      c.height = cfg.height;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, cfg.width, cfg.height);

      const contentW = cfg.width - cfg.paddingLeft - cfg.paddingRight;
      const cx = cfg.paddingLeft + contentW / 2;

      if (cfg.shape === 'pump-bottle' || cfg.shape === 'tall-mist') {
        const bw = contentW * 0.68;
        const bh = cfg.height * 0.54;
        const bx = cx - bw / 2;
        const by = cfg.height * 0.34;

        // Bottle body
        const bodyGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
        bodyGrad.addColorStop(0, cfg.bodyColor);
        bodyGrad.addColorStop(0.28, cfg.highlightColor);
        bodyGrad.addColorStop(0.6, cfg.bodyColor);
        bodyGrad.addColorStop(1, '#22150D');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, [28, 28, 16, 16]);
        ctx.fill();

        // Shoulder & neck
        ctx.fillStyle = cfg.capColor;
        ctx.beginPath();
        ctx.roundRect(cx - bw * 0.2, by - 64, bw * 0.4, 70, 8);
        ctx.fill();

        if (cfg.shape === 'pump-bottle') {
          ctx.fillRect(cx - bw * 0.08, by - 124, bw * 0.16, 64);
          ctx.beginPath();
          ctx.roundRect(cx - bw * 0.12, by - 148, bw * 0.44, 30, 10);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.roundRect(cx - bw * 0.16, by - 130, bw * 0.32, 70, 10);
          ctx.fill();
        }

        // Studio specular highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.roundRect(bx + bw * 0.14, by + 26, bw * 0.09, bh - 52, 8);
        ctx.fill();

        // Label
        const lw = bw * 0.74;
        const lh = bh * 0.5;
        const lx = cx - lw / 2;
        const ly = by + bh * 0.24;
        ctx.fillStyle = cfg.labelBg;
        ctx.beginPath();
        ctx.roundRect(lx, ly, lw, lh, 6);
        ctx.fill();

        ctx.fillStyle = cfg.darkLabel ? '#FAF7F0' : '#1E1B18';
        ctx.textAlign = 'center';
        ctx.font = '600 40px Georgia, serif';
        ctx.fillText(cfg.brand, cx, ly + lh * 0.42);
        ctx.font = '600 16px sans-serif';
        ctx.fillText(cfg.sub, cx, ly + lh * 0.64);
        ctx.fillStyle = 'rgba(30,27,24,0.35)';
        ctx.fillRect(cx - lw * 0.25, ly + lh * 0.74, lw * 0.5, 2);
      } else if (cfg.shape === 'dropper') {
        const bw = contentW * 0.68;
        const bh = cfg.height * 0.50;
        const bx = cx - bw / 2;
        const by = cfg.height * 0.38;

        const bodyGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
        bodyGrad.addColorStop(0, cfg.bodyColor);
        bodyGrad.addColorStop(0.32, cfg.highlightColor);
        bodyGrad.addColorStop(1, '#182A23');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, [26, 26, 14, 14]);
        ctx.fill();

        // Dropper collar & bulb
        ctx.fillStyle = '#B89B72';
        ctx.beginPath();
        ctx.roundRect(cx - bw * 0.22, by - 58, bw * 0.44, 62, 6);
        ctx.fill();
        ctx.fillStyle = cfg.capColor;
        ctx.beginPath();
        ctx.roundRect(cx - bw * 0.14, by - 145, bw * 0.28, 92, [28, 28, 4, 4]);
        ctx.fill();

        const lw = bw * 0.76;
        const lh = bh * 0.54;
        ctx.fillStyle = cfg.labelBg;
        ctx.beginPath();
        ctx.roundRect(cx - lw / 2, by + bh * 0.22, lw, lh, 6);
        ctx.fill();

        ctx.fillStyle = '#1C1917';
        ctx.textAlign = 'center';
        ctx.font = '600 38px Georgia, serif';
        ctx.fillText(cfg.brand, cx, by + bh * 0.46);
        ctx.font = '600 15px sans-serif';
        ctx.fillText(cfg.sub, cx, by + bh * 0.60);
      } else if (cfg.shape === 'jar') {
        const bw = contentW * 0.76;
        const bh = cfg.height * 0.44;
        const bx = cx - bw / 2;
        const by = cfg.height * 0.40;

        const bodyGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
        bodyGrad.addColorStop(0, '#B9A48B');
        bodyGrad.addColorStop(0.35, cfg.highlightColor);
        bodyGrad.addColorStop(1, '#9E8870');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, [14, 14, 34, 34]);
        ctx.fill();

        // Lid
        ctx.fillStyle = cfg.capColor;
        ctx.beginPath();
        ctx.roundRect(bx - 6, by - 76, bw + 12, 82, [16, 16, 6, 6]);
        ctx.fill();

        const lw = bw * 0.72;
        const lh = bh * 0.52;
        ctx.fillStyle = cfg.labelBg;
        ctx.beginPath();
        ctx.roundRect(cx - lw / 2, by + bh * 0.24, lw, lh, 6);
        ctx.fill();

        ctx.fillStyle = '#FAF7F0';
        ctx.textAlign = 'center';
        ctx.font = '600 40px Georgia, serif';
        ctx.fillText(cfg.brand, cx, by + bh * 0.48);
        ctx.font = '600 16px sans-serif';
        ctx.fillText(cfg.sub, cx, by + bh * 0.63);
      } else {
        // Tube
        const bw = contentW * 0.62;
        const bh = cfg.height * 0.62;
        const bx = cx - bw / 2;
        const by = cfg.height * 0.20;

        const bodyGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
        bodyGrad.addColorStop(0, cfg.bodyColor);
        bodyGrad.addColorStop(0.38, cfg.highlightColor);
        bodyGrad.addColorStop(1, '#202620');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(bx - 18, by);
        ctx.lineTo(bx + bw + 18, by);
        ctx.lineTo(bx + bw * 0.84, by + bh);
        ctx.lineTo(bx + bw * 0.16, by + bh);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = cfg.capColor;
        ctx.beginPath();
        ctx.roundRect(cx - bw * 0.22, by + bh - 4, bw * 0.44, 74, 8);
        ctx.fill();

        const lw = bw * 0.64;
        const lh = bh * 0.34;
        ctx.fillStyle = cfg.labelBg;
        ctx.beginPath();
        ctx.roundRect(cx - lw / 2, by + bh * 0.28, lw, lh, 6);
        ctx.fill();

        ctx.fillStyle = '#1B1917';
        ctx.textAlign = 'center';
        ctx.font = '600 38px Georgia, serif';
        ctx.fillText(cfg.brand, cx, by + bh * 0.43);
        ctx.font = '600 15px sans-serif';
        ctx.fillText(cfg.sub, cx, by + bh * 0.53);
      }

      return c.toDataURL('image/png');
    }, p);

    const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT_DIR, 'products', p.file), buf);
  }

  const csvContent = [
    'output_name,backdrop,product,title,tagline',
    '01_slow_mornings,travertine_01.png,oat_cleanser.png,Slow mornings,Daily oat cleanser',
    '02_lumen_ritual,sage_studio.png,lumen_serum.png,"Brighter days, pure glow",15% Vitamin C + Ferulic',
    '03_solis_barrier,terracotta_linen.png,solis_cream.png,Deep calm,Ceramide barrier cream',
    '04_flora_vertical_test,sage_studio.png,flora_mist.png,Botanical hydration,Balancing neroli facial mist',
    '05_terra_long_title,travertine_01.png,terra_balm.png,Restorative Botanical Mineral Clay Clarifying Treatment Mask,Weekly reset for calm skin',
  ].join('\n');

  fs.writeFileSync(path.join(OUT_DIR, 'inputs.csv'), csvContent, 'utf8');

  await browser.close();
  console.log('Generated sample-pack assets and inputs.csv in', OUT_DIR);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
