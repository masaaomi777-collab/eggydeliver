class ArcadeAudioSystem {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private isEngineRunning: boolean = false;

  private init() {
    if (!this.ctx) {
      // 兼容一些老旧浏览器
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // 播放简单的街机乐音 (用于合成各种音效)
  private playTone(freq: number, type: OscillatorType, duration: number, gainStart: number, decay: boolean = true) {
    this.init();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gain.gain.setValueAtTime(gainStart, this.ctx.currentTime);

      if (decay) {
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
      } else {
        gain.gain.setValueAtTime(gainStart, this.ctx.currentTime + duration * 0.8);
        gain.gain.linearRampToValueAtTime(0.001, this.ctx.currentTime + duration);
      }

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch (e) {
      console.warn('Audio play error:', e);
    }
  }

  // 拾取食物的“叮”声
  playPickFood() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // 连续两个高音，造成清脆的晶莹感
    this.playTone(880, 'sine', 0.08, 0.2);
    setTimeout(() => {
      this.playTone(1320, 'sine', 0.12, 0.2);
    }, 60);
  }

  // 交付货物的喜悦金币声
  playDeliverSuccess() {
    this.init();
    if (!this.ctx) return;
    // 渐进琶音，听上去非常有街机街头感
    const tones = [523, 659, 784, 1046, 1318, 1568];
    tones.forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, 'triangle', 0.15, 0.25);
      }, idx * 70);
    });
  }

  // 碰撞
  playCollision() {
    this.init();
    if (!this.ctx) return;
    // 制造低沉饱满的碰撞噪音
    try {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.3);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(90, this.ctx.currentTime);
      osc2.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + 0.3);

      gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.35);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc2.start();
      osc.stop(this.ctx.currentTime + 0.35);
      osc2.stop(this.ctx.currentTime + 0.35);
    } catch (e) {
      console.warn(e);
    }
  }

  // 氮气喷火加速
  playBoost() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // 狂野的上升锯齿音
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(1000, now + 0.5);

      gain.connect(this.ctx.destination);
      osc.connect(gain);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.linearRampToValueAtTime(0.3, now + 0.3);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

      osc.start();
      osc.stop(now + 0.6);
    } catch (e) {
      console.warn(e);
    }
  }

  // 跳跃
  playJump() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.linearRampToValueAtTime(800, now + 0.25);

      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(now + 0.3);
    } catch (e) {
      console.warn(e);
    }
  }

  // 传送门科幻穿梭
  playPortal() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      // 连续多次向上扫频
      const playSweep = (delay: number) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, this.ctx.currentTime + delay);
        osc.frequency.exponentialRampToValueAtTime(1800, this.ctx.currentTime + delay + 0.2);
        gain.gain.setValueAtTime(0.15, this.ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + delay + 0.2);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(this.ctx.currentTime + delay);
        osc.stop(this.ctx.currentTime + delay + 0.2);
      };
      playSweep(0);
      playSweep(0.08);
      playSweep(0.16);
    } catch (e) {
      console.warn(e);
    }
  }

  // QTE 击打及结果
  playQTEClick() {
    this.playTone(600, 'triangle', 0.05, 0.3);
  }

  playQTEResult(success: boolean) {
    this.init();
    if (!this.ctx) return;
    if (success) {
      // 成功欢呼曲
      const notes = [523, 659, 784, 1046];
      notes.forEach((f, i) => {
        setTimeout(() => this.playTone(f, 'sine', 0.15, 0.25), i * 80);
      });
    } else {
      // 失败降音
      const notes = [392, 349, 311, 261];
      notes.forEach((f, i) => {
        setTimeout(() => this.playTone(f, 'sawtooth', 0.2, 0.2), i * 100);
      });
    }
  }

  // 倒计时嘀嗒警告
  playAlert() {
    this.playTone(1000, 'sine', 0.05, 0.2, false);
  }

  // 开启/调整引擎声音
  startEngine() {
    this.init();
    if (!this.ctx || this.isEngineRunning) return;

    try {
      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();

      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.setValueAtTime(60, this.ctx.currentTime); // 基础怠速
      this.engineGain.gain.setValueAtTime(0.05, this.ctx.currentTime);

      this.engineOsc.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);

      this.engineOsc.start();
      this.isEngineRunning = true;
    } catch (e) {
      console.warn('Engine sound error:', e);
    }
  }

  updateEngine(speedRatio: number) {
    this.init();
    if (!this.ctx || !this.isEngineRunning || !this.engineOsc || !this.engineGain) return;

    try {
      // speedRatio 0到1，映射到 50Hz 到 180Hz 频率，并且根据油门大小微调音量
      const targetFreq = 50 + speedRatio * 150;
      this.engineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.1);
      
      const targetGain = 0.03 + speedRatio * 0.07;
      this.engineGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.1);
    } catch (e) {
      // 忽略可能的多重调用异常
    }
  }

  stopEngine() {
    if (this.engineOsc && this.isEngineRunning) {
      try {
        this.engineOsc.stop();
        this.engineOsc.disconnect();
      } catch (e) {}
      this.engineOsc = null;
      this.engineGain = null;
      this.isEngineRunning = false;
    }
  }
}

export const arcadeAudio = new ArcadeAudioSystem();
