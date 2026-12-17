import { useEffect, useRef } from 'react';
import { useStore, now, mySession, isPhone } from '../store';
import { phaseAt, PHASE_LABEL } from '../../../shared/session';
import { play, playBanSequence } from '../audio';
import { KAIJING_TIPS } from '../texts';
import { currentService } from '../world/service';

/**
 * 一支香的“维那”：盯着时间线，在阶段切换时敲法器、给提示。
 * 用定时器而不是渲染循环，这样极简画面暂停 3D 渲染时也照常运行。
 */
export function Director() {
  const last = useRef<Record<string, string>>({});
  useEffect(() => {
    const id = setInterval(() => {
      const st = useStore.getState();
      const t = now();
      const mine = mySession();
      const plans = [mine?.plan, st.groupPlan].filter(Boolean) as NonNullable<typeof st.groupPlan>[];
      const seen = new Set<string>();
      for (const plan of plans) {
        if (seen.has(plan.id)) continue; seen.add(plan.id);
        const info = phaseAt(plan, t);
        const phase = info?.phase ?? 'before';
        if (last.current[plan.id] === phase) continue;
        const first = last.current[plan.id] === undefined;
        last.current[plan.id] = phase;
        if (first && phase !== 'daban') continue; // 刚进来时不补敲之前的法器
        const joined = mine?.plan.id === plan.id;
        if (phase === 'daban') {
          playBanSequence();
          st.say(joined ? '打板集众：请入禅堂，向圣僧问讯' : '禅堂打板，一支香即将开始。可到禅堂随众');
        }
        if (!joined) continue;
        if (phase === 'xingxiang') { play('xiangban'); st.say('行香：目光低垂，随众顺时针绕行，由慢到快'); }
        if (phase === 'zhijing') { play('xiangban'); play('xiangban', 0.5); st.say('止静：归位上座'); }
        if (phase === 'zuoxiang') { st.say(''); if (isPhone) st.set({ minimal: true }); }
        if (phase === 'kaijing') { play('yinqing'); st.set({ minimal: false }); st.say(PHASE_LABEL.kaijing); }
        if (phase === 'done') {
          st.say('一支香圆满');
          if (plan.mode === 'solo') st.set({ soloPlan: null });
        }
      }
      // 早晚课：开始前五分钟提醒；开始时钟鼓（早课先钟后鼓，晚课先鼓后钟）
      const sv = currentService(t);
      const pre = 'svc-pre-' + sv.startAt, go = 'svc-go-' + sv.startAt;
      if (!sv.live && sv.startAt - t < 5 * 60_000 && !last.current[pre]) {
        last.current[pre] = '1';
        st.say(`${sv.name}五分钟后开始，大家一起诵《心经》。可前往大雄宝殿，也可在原地一起听`);
      }
      if (sv.live && t < sv.chantAt && !last.current[go]) {
        last.current[go] = '1';
        const bells = () => { play('bell', 0); play('bell', 6); play('bell', 12); };
        if (sv.id === 'zaoke') { bells(); [16, 17.2, 18.4].forEach((w) => play('drum', w)); }
        else { [0, 1.2, 2.4].forEach((w) => play('drum', w)); play('bell', 5); play('bell', 11); play('bell', 17); }
        st.say(`${sv.name}开始，点左上角“一起听”随众诵经`);
      }
      // 大殿个人静坐：时间到了敲引磬
      if (st.selfSit && t >= st.selfSit.endAt && !last.current['self-' + st.selfSit.startAt]) {
        last.current['self-' + st.selfSit.startAt] = 'done';
        play('yinqing'); play('yinqing', 1.6);
        st.say(KAIJING_TIPS);
        st.set({ selfSit: null, minimal: false });
      }
    }, 250);
    return () => clearInterval(id);
  }, []);
  return null;
}
