#!/bin/zsh
# Un seul Blender à la fois pour tout le projet, en priorité basse et sur 4 cœurs : le Mac de Mathieu doit rester utilisable.
# usage : scripts/bl.sh --python script.py -- arguments
V=/tmp/brise-lance-blender.verrou
for i in {1..600}; do
  if mkdir $V 2>/dev/null; then echo $$ > $V/pid; break; fi
  p=$(cat $V/pid 2>/dev/null); [[ -n $p ]] && ! kill -0 $p 2>/dev/null && rm -rf $V
  sleep .5; [[ $i == 600 ]] && { echo "un autre Blender tourne depuis 5 min, j'abandonne"; exit 1 }
done
trap 'rm -rf $V' EXIT INT TERM
nice -n 15 blender -b -t 4 "$@"
