import { addMonths, endOfMonth, isSameMonth, startOfMonth } from "date-fns";
import { useEffect } from "react";
import { getPresetRange, useDateRangeFilter } from "@/components/DateRangeFilter";

// A virada do dia acompanha os atalhos, preservando datas escolhidas manualmente.
export function usePeriodoPainel() {
  const filtro = useDateRangeFilter();
  const {preset, range, onChange} = filtro;
  useEffect(()=>{
    if (preset === "custom") return;
    const conferir = () => {
      if (!document.hidden && Date.now() > +range.to) onChange(preset,getPresetRange(preset));
    };
    const timer = window.setInterval(conferir,15000);
    document.addEventListener("visibilitychange",conferir);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",conferir);
    };
  }, [preset,range,onChange]);
  function mudarMes(n:number) {
    const inicio = addMonths(startOfMonth(range.from),n);
    const hoje = new Date();
    if (inicio > hoje) return;
    if (isSameMonth(inicio,hoje)) onChange("month",getPresetRange("month"));
    else onChange("custom",{from:inicio,to:endOfMonth(inicio)});
  }
  return { ...filtro, mudarMes };
}
