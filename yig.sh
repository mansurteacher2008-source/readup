#!/usr/bin/env bash
# Saytni chiqishga yig‘adi: bash yig.sh <papka> <versiya> [api manzili]
# Kod har safar yangi versiya papkasiga tushadi, shunda telefon eski nusxani xotirasidan ochib qo‘ymaydi.
set -euo pipefail
chiq=$1; v=$2; api=${3:-}
mkdir -p "$chiq/v/$v/server"
cp -r .nojekyll manifest.webmanifest rasm shrift kutubxona "$chiq/"
cp -r css js "$chiq/v/$v/"
cp -r server/src "$chiq/v/$v/server/"
sed -i 's#\.\./shrift/#../../../shrift/#g' "$chiq/v/$v/css/uslub.css"
printf "window.READUP = { api: '%s' };\n" "$api" > "$chiq/v/$v/config.js"
sed -e "s#css/uslub.css#v/$v/css/uslub.css#" -e "s#js/app.js#v/$v/js/app.js#" -e "s#\"config.js\"#\"v/$v/config.js\"#" index.html > "$chiq/index.html"
