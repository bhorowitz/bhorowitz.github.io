#!/bin/bash
# Is the gradient steadier with more particles? Same sweep as the demo for 600 to 8,000 particles, 30 starting speeds from 0.75 to 1.05, to time 60, several random clusters per size.
# Softening: a = 0.1 throughout; b = 0.1 at 600, shrinking with the particle spacing, N^(-1/3); c = 0.05 throughout (the demo's sharpest). Analysis: nscan.py
#   g++ -O3 -march=native -ffast-math -fopenmp -o sweep sweep.cpp; ./nscan.sh ./sweep OUTDIR     (30 CPU threads, about two hours)
export OMP_NUM_THREADS=30; mkdir -p "$2"
run() { nice "$1" "$3" "$4" 30 .75 1.05 60 5 "$2/tmp" - "$5" "${7:-.02}" && mv "$2/tmp" "$2/$6_$3_$5.bin"; echo "$6 N $3 softening $4 seed $5 dt ${7:-.02} $(date +%T)"; }
for ns in "600 8" "1200 8" "2000 6" "4000 4" "8000 3"; do set -- "$1" "$2" $ns; N=$3; e=$(awk "BEGIN{printf \"%.5f\", .1*(600/$N)^(1/3)}")
  for s in $(seq 4 $((3 + $4))); do run "$1" "$2" $N .1 $s a; [ $N = 600 ] || run "$1" "$2" $N $e $s b; run "$1" "$2" $N .05 $s c; done; done
run "$1" "$2" 600 .05 4 c-halfstep .01; run "$1" "$2" 4000 .05313 4 b-halfstep .01
