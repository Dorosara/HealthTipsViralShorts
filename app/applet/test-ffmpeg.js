import ffmpeg from 'ffmpeg-static';
import { execSync } from 'child_process';
console.log(ffmpeg);
try {
  const out = execSync(`${ffmpeg} -version`).toString();
  console.log(out.substring(0, 50));
} catch (e) {
  console.error(e);
}
