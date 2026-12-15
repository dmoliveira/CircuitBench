.section .text
.global main
main:
    ldi r16, 1
    out 4, r16
again:
    out 5, r16
    nop
    out 5, r1
    rjmp again
