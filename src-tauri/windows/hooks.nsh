; Хуки установщика (NSIS) для EmVo TG Bots.
; После копирования файлов проверяем Python 3.11+ и библиотеку aiogram — они нужны для ЗАПУСКА
; ботов, которых создаёт программа (сам конструктор их не требует). Чего нет — доустанавливаем.
; Ошибка установки зависимостей НЕ прерывает установку программы.

!define EMVO_PY_VERSION "3.12.8"
!define EMVO_PY_URL "https://www.python.org/ftp/python/${EMVO_PY_VERSION}/python-${EMVO_PY_VERSION}-amd64.exe"

!macro NSIS_HOOK_POSTINSTALL
  DetailPrint "Проверка Python 3.11+ ..."
  StrCpy $R8 ""

  ; 1) уже установленный Python (лаунчер py или python в PATH)
  nsExec::ExecToLog 'cmd /c py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3,11) else 1)"'
  Pop $0
  ${If} $0 == 0
    StrCpy $R8 "py -3"
  ${Else}
    nsExec::ExecToLog 'cmd /c python -c "import sys; sys.exit(0 if sys.version_info >= (3,11) else 1)"'
    Pop $0
    ${If} $0 == 0
      StrCpy $R8 "python"
    ${EndIf}
  ${EndIf}

  ; 2) нет Python — скачиваем и ставим тихо, только для текущего пользователя (права администратора не нужны)
  ${If} $R8 == ""
    DetailPrint "Python не найден. Скачиваю Python ${EMVO_PY_VERSION} (около 25 МБ) ..."
    nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri ${EMVO_PY_URL} -OutFile \"$TEMP\emvo-python-setup.exe\""'
    Pop $0
    ${If} $0 == 0
      DetailPrint "Устанавливаю Python (1-2 минуты) ..."
      ExecWait '"$TEMP\emvo-python-setup.exe" /quiet InstallAllUsers=0 PrependPath=1 Include_launcher=1 Include_test=0 Include_doc=0 Shortcuts=0' $0
      Delete "$TEMP\emvo-python-setup.exe"
      ${If} $0 == 0
        StrCpy $R8 '"$LOCALAPPDATA\Programs\Python\Python312\python.exe"'
      ${EndIf}
    ${EndIf}
  ${EndIf}

  ; 3) библиотека aiogram
  ${If} $R8 == ""
    MessageBox MB_OK|MB_ICONEXCLAMATION "Программа установлена, но Python 3.11+ поставить не удалось (нет интернета?).$\r$\n$\r$\nЧтобы запускать созданных ботов, установите Python с python.org (отметьте «Add python.exe to PATH») и выполните в терминале:$\r$\npip install aiogram"
  ${Else}
    DetailPrint "Устанавливаю aiogram ..."
    nsExec::ExecToLog 'cmd /c $R8 -m pip install --upgrade --disable-pip-version-check aiogram'
    Pop $0
    ${If} $0 != 0
      MessageBox MB_OK|MB_ICONEXCLAMATION "Программа установлена, но библиотеку aiogram поставить не удалось.$\r$\n$\r$\nВыполните в терминале:$\r$\npip install aiogram"
    ${EndIf}
  ${EndIf}
!macroend
