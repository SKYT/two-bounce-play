import {drawMannequin, showingMannequin} from './mannequin.js';

async function decodeAtlas(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

export async function loadPlayer(spec) {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)');
  // Composed outfits arrive as canvases (atlasImage/motionImage); sheet players as URLs.
  const [image, motionImage] = await Promise.all([
    spec.atlasImage ?? decodeAtlas(spec.atlas),
    spec.motionImage ?? (spec.motionAtlas ? decodeAtlas(spec.motionAtlas) : null)
  ]);
  return {
    pose(state, elapsed) {
      const keys = spec.poses[state] || spec.poses.ready;
      const loop = spec.loopMs?.[state];
      const time = loop ? elapsed % loop : elapsed;
      let cell = keys[0][1];
      for (const [start, next] of keys) {
        if (time < start) break;
        cell = next;
      }
      const jump = spec.jump;
      const t = state === 'flight' ? Math.min(1, Math.max(0, (elapsed - jump.startMs) / jump.durationMs)) : 0;
      const pose = {cell, lift: 4 * jump.peakPixels * t * (1 - t)};
      if (state === 'ready' && spec.readyGrip?.[cell]) pose.readyGrip = spec.readyGrip[cell];
      if (state === 'hold' && spec.holdGrip?.[cell]) {
        const grip=spec.holdGrip[cell];
        pose.holdGrip=Number.isInteger(grip.ready) ? spec.readyGrip[grip.ready] : grip;
      }
      if (motionImage && !reduced?.matches && state === 'flight') {
        const beat = spec.flightMotion?.find(([from, to]) => elapsed >= from && elapsed < to);
        if (beat) pose.motionCell = beat[2];
      }
      return pose;
    },
    hand(feet, facing, scale, pose) {
      const [x,y] = (pose.readyGrip ?? pose.holdGrip)?.hand ?? spec.hands[pose.cell];
      return {x: feet.x + facing * scale * (x - spec.pivot[0]),
        y: feet.y + scale * (y - spec.pivot[1] - pose.lift)};
    },
    // Fingers over the ball (composed players with layers/grip.png): call after drawing the held ball.
    drawGrip(ctx, feet, facing, scale, pose) {
      if (spec.shotRig && showingMannequin()) return;
      if (spec.gripImage && (pose.motionCell == null || spec.shotRig)) this.draw(ctx, feet, facing, scale, pose, spec.gripImage);
      const grip=pose.readyGrip ?? pose.holdGrip;
      if (!grip) return;
      const {fingers, palette, foreground} = grip;
      ctx.save();
      ctx.translate(feet.x, feet.y - pose.lift * scale);
      const ratio=spec.cellSize/spec.drawSize;
      ctx.scale(facing * scale, scale);
      ctx.translate(-spec.pivot[0], -spec.pivot[1]);
      // These few skin-tone pixels sit on the near edges of the ball, not behind it.
      if (foreground) {
        const sx=pose.cell % spec.columns * spec.cellSize;
        const sy=Math.floor(pose.cell / spec.columns) * spec.cellSize;
        for (const [x,y,w,h] of foreground) ctx.drawImage(image,sx+x*ratio,sy+y*ratio,w*ratio,h*ratio,x,y,w,h);
      }
      for (const [x,y,width,color] of fingers ?? []) {
        ctx.fillStyle=palette[color];
        ctx.fillRect(x,y,width,1);
      }
      ctx.restore();
    },
    draw(ctx, feet, facing, scale, pose, sheet = null) {
      const size = spec.cellSize;
      // On a small backing canvas several source texels can contribute to one screen pixel.
      // Sample them together so thin facial lines survive subpixel movement.
      const downsample = Math.abs(ctx.getTransform().a) * scale * spec.drawSize < size;
      ctx.save();
      ctx.translate(feet.x, feet.y - pose.lift * scale);
      ctx.scale(facing * scale, scale);
      ctx.imageSmoothingEnabled = downsample;
      if (spec.shotRig && showingMannequin()) {
        ctx.translate(-spec.pivot[0],-spec.pivot[1]);
        drawMannequin(ctx,spec.shotRig,pose.cell);
        ctx.restore();
        return;
      }
      const cell = sheet ? pose.cell : (pose.motionCell ?? pose.cell);
      const atlas = sheet ?? (pose.motionCell == null ? image : motionImage);
      const sx=cell % spec.columns * size, sy=Math.floor(cell / spec.columns) * size;
      const palm=(pose.readyGrip ?? pose.holdGrip)?.palm;
      if (!sheet && palm) {
        // Reposition the existing far palm only in the poses with an authored grip.
        // Authored palm crops are in draw coordinates, not source atlas pixels.
        const [x,y,w,h,dx]=palm.map(value=>value*size/spec.drawSize);
        const k=spec.drawSize / size;
        const patch=(u,v,width,height,toX=u)=>{
          ctx.drawImage(atlas,sx+u,sy+v,width,height,-spec.pivot[0]+toX*k,-spec.pivot[1]+v*k,width*k,height*k);
        };
        patch(0,0,size,y);
        patch(0,y,x,h);
        patch(x+w,y,size-x-w,h);
        patch(0,y+h,size,size-y-h);
        patch(x,y,w,h,x+dx);
      } else {
        ctx.drawImage(atlas,sx,sy,size,size,-spec.pivot[0],-spec.pivot[1],spec.drawSize,spec.drawSize);
      }
      ctx.restore();
    }
  };
}
