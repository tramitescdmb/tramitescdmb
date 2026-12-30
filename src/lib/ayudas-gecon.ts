/**
 * Textos de ayuda de los campos de GECON (ícono «i» junto a cada campo). Citan el Manual de Contratación
 * (A-BS-MA01 v5) y el procedimiento de contratación directa de servicios profesionales (A-BS-PR29).
 */
export const AYUDA_GECON = {
  modalidad:
    "Según el Manual de Contratación (A-BS-MA01 v5, cap. 6), la regla general es la licitación pública y las demás modalidades proceden en los casos que fija la ley. La modalidad define el prefijo del código del proceso. Si el valor no pasa de la mínima cuantía, la mínima cuantía prevalece, salvo en contratación directa.",
  causal:
    "Causales de contratación directa del Decreto 1082 de 2015 que recoge el Manual de Contratación. La causal da el prefijo del código del proceso: CD-CPS para prestación de servicios profesionales y de apoyo a la gestión (procedimiento A-BS-PR29), CD-CI para interadministrativos, CD-UM para urgencia manifiesta, entre otras.",
  codigoProceso:
    "Lo define el Manual de Contratación (A-BS-MA01 v5, «Código de procesos realizados por la CDMB»): sigla de la modalidad y la causal, número del proceso y vigencia. Ejemplo: CD-CPS-0002-2026.\nSi lo deja vacío, el SIC asigna el siguiente número de esa modalidad en la vigencia (Administración → Consecutivos). Escríbalo solo si el proceso ya tiene código.",
  valor:
    "En pesos colombianos, sin puntos ni signos. El SIC lo compara con los topes de cuantía de la vigencia (GECON → Reglas del proceso → Topes de cuantía) para revisar que corresponda a la modalidad elegida.",
  procesoSecop:
    "Identificador del proceso en SECOP II, de la etapa precontractual. Empieza por CO1.BDOS., por ejemplo CO1.BDOS.10549540. Con él se enlaza la copia de los datos de SECOP II.",
  numeroContrato:
    "Número que la Oficina de Contratación le asigna al contrato y que queda en SECOP II, por ejemplo 210-17017-8. Según el procedimiento A-BS-PR29 (actividades 18 y 19), se asigna junto con la fecha del contrato cuando el Jefe de Contratación aprueba el anexo complementario.",
  fechaSuscripcion:
    "Fecha del contrato: la que la Oficina de Contratación asigna al numerarlo y con la que el contrato se edita y se acepta en SECOP II (A-BS-PR29, actividades 19 a 21).",
  fechaInicio:
    "Fecha del acta de inicio. Desde ella se calculan los plazos y los vencimientos, y con la fecha de fin define si el contrato está vigente.",
  fechaFin:
    "Fecha prevista de terminación según el plazo del contrato. Mientras el contrato esté vigente (entre el inicio y el fin), el contratista firma con su cargo y con la dependencia del contrato.",
} as const;
